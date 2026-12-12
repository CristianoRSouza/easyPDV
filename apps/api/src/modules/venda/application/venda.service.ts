import { Injectable } from "@nestjs/common";
import type {
  VendaAbertaRequisicao,
  VendaAbertaResposta,
  VendaClienteAtualizarRequisicao,
  VendaClienteAtualizarResposta,
  VendaDescontoRequisicao,
  VendaDescontoResposta,
  VendaEstornarRequisicao,
  VendaEstornarResposta,
  VendaFinalizarRequisicao,
  VendaFinalizarResposta,
  VendaItemAddRequisicao,
  VendaItemAddResposta,
  VendaItemAtualizarRequisicao,
  VendaItemAtualizarResposta,
  VendaNovaRequisicao,
  VendaNovaResposta,
} from "@easypdv/shared";
import { codigoDoTerminal } from "../../../common/auth/terminal";
import type { SessaoDoOperador } from "../../../common/auth/token.service";
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import type { DbService, Sql } from "../../../db/db.service";
import type { LiberacaoService } from "../../liberacao/application/liberacao.service";
import { descontoAcimaDoTeto, montarAjuste, percentualDeDesconto, type AjusteGeral } from "../domain/calculo-venda";
import { arredondarQuantidade, formatarReais, paraCentavos, paraReais } from "../domain/dinheiro";
import { VendaRepository, type OperadorRow, type TerminalRow, type VendaRow } from "../infrastructure/venda.repository";
import { montarItem, montarItemAberta, montarTotais, preferenciaDoCliente } from "./montagem";
import { TotaisVendaService } from "./totais-venda.service";

/** Códigos de operação protegida (banco.md / seed 0001_reference). */
export const OPERACAO = { LIBERACAO_CREDITO: 26, CANCELAR_VENDA: 30, ESTORNAR_ITEM: 31, DESCONTO_ACIMA_DO_TETO: 32 } as const;

export type Liberacao = Pick<LiberacaoService, "registrarUso">;

export const MSG_VENDA = {
  caixaInvalido: "Caixa não está aberto ou controle inválido",
  terminalNaoEncontrado: (c: number) => `Terminal não encontrado: ${c}`,
  operadorNaoEncontrado: (c: number) => `Operador não encontrado: ${c}`,
  jaExisteAberta: (n: number) => `Já existe uma venda aberta neste caixa (cupom ${n}).`,
  semVendaAberta: "Nenhuma venda aberta para este caixa.",
  naoEncontrada: "Venda não encontrada.",
  fechada: "Venda já finalizada: não pode ser alterada.",
  estornada: "Venda estornada: não pode ser alterada.",
  produtoNaoEncontrado: (c: number) => `Produto não encontrado: ${c}`,
  itemNaoEncontrado: "Item não encontrado na venda.",
  itemJaEstornado: "Item já estornado.",
  clienteNaoEncontrado: (c: string) => `Cliente não encontrado: ${c}`,
  clienteInativo: (c: string) => `Cliente inativo: ${c}`,
  clienteComPagamentos: "Não é possível trocar o cliente: a venda já tem pagamentos lançados.",
  clienteAtualizado: "Cliente da venda atualizado com sucesso.",
  jaEstornada: "Venda já está estornada.",
  nfceValida: (n: number) => `Venda com NFC-e ${n} emitida: cancele a nota antes de estornar a venda.`,
  tefAprovado: (nsus: string[]) =>
    `Venda com transação TEF aprovada (NSU ${nsus.join(", ")}): cancele a transação antes de estornar a venda.`,
  estornoOk: "Venda estornada com sucesso.",
  finalizarEstornada: "Venda estornada não pode ser finalizada.",
  finalizarSemItens: "Venda sem itens não pode ser finalizada.",
  finalizarFalta: (c: number) => `Pagamentos não cobrem o total da venda. Falta ${formatarReais(c)}.`,
  finalizada: "Venda finalizada com sucesso.",
  idLiberacaoInvalido: "id_liberacao inválido.",
  quantidadeFracionada: (unidade: string) => `Produto vendido por unidade (${unidade}) não aceita quantidade fracionada.`,
  descontoAcimaDoTeto: (percentual: number, teto: number) =>
    `Desconto de ${porcento(percentual)}% passou do limite de ${porcento(teto)}% do operador depois da alteração dos itens. ` +
    "Reaplique o desconto para pedir a liberação.",
} as const;

function porcento(n: number): string {
  return n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

/** Converte o `id_liberacao` do contrato (string) para número. */
export function numeroDaLiberacao(id: string | undefined): number | null {
  if (id === undefined) return null;
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) throw new ErroDoPdv(MSG_VENDA.idLiberacaoInvalido, 400);
  return n;
}

const SEM_DB = new Proxy({} as DbService, {
  get() {
    throw new Error("VendaService sem DbService: passe o DbService no construtor para usar as rotas.");
  },
});
const SEM_LIBERACAO: Liberacao = {
  registrarUso: () => Promise.reject(new Error("VendaService sem LiberacaoService no construtor.")),
};

/**
 * Todas as dependências têm padrão para que `new VendaService()` sirva ao `finalizar(tx, …)`
 * (contrato com o API-3), que só precisa da transação recebida.
 */
@Injectable()
export class VendaService {
  constructor(
    private readonly db: DbService = SEM_DB,
    private readonly repo: VendaRepository = new VendaRepository(),
    private readonly totais: TotaisVendaService = new TotaisVendaService(repo),
    private readonly liberacao: Liberacao = SEM_LIBERACAO,
  ) {}

  // -------------------------------------------------------------------------------------------
  // Apoio comum (também usado por pagamento e TEF)
  // -------------------------------------------------------------------------------------------

  async terminalDaSessao(tx: Sql, sessao: SessaoDoOperador): Promise<TerminalRow> {
    const codigo = codigoDoTerminal(sessao);
    const t = await this.repo.terminalPorCodigo(tx, codigo);
    if (!t) throw new ErroDoPdv(MSG_VENDA.terminalNaoEncontrado(codigo), 404);
    return t;
  }

  async operadorDaSessao(tx: Sql, sessao: SessaoDoOperador): Promise<OperadorRow> {
    const op = await this.repo.operadorPorCodigo(tx, sessao.operatorId);
    if (!op) throw new ErroDoPdv(MSG_VENDA.operadorNaoEncontrado(sessao.operatorId), 404);
    return op;
  }

  /**
   * Venda pela chave natural, travada (`for update`) e do terminal da sessão. Com `exigirAberta`,
   * recusa vendas finalizadas/estornadas (409).
   */
  async vendaTravada(tx: Sql, sessao: SessaoDoOperador, cashSessionId: number, numero: number, exigirAberta = true): Promise<VendaRow> {
    const v = await this.repo.vendaPorNumero(tx, cashSessionId, numero, true);
    if (!v || v.terminal_code !== codigoDoTerminal(sessao)) throw new ErroDoPdv(MSG_VENDA.naoEncontrada, 404);
    if (exigirAberta && v.status === "closed") throw new ErroDoPdv(MSG_VENDA.fechada, 409);
    if (exigirAberta && v.status === "cancelled") throw new ErroDoPdv(MSG_VENDA.estornada, 409);
    return v;
  }

  // -------------------------------------------------------------------------------------------
  // Rotas
  // -------------------------------------------------------------------------------------------

  /** POST /venda/nova — o número sai de `cash_sessions.last_sale_number` (linha travada). */
  nova(sessao: SessaoDoOperador, req: VendaNovaRequisicao): Promise<VendaNovaResposta> {
    return this.db.transaction(async (tx) => {
      const terminal = await this.terminalDaSessao(tx, sessao);
      const caixa = await this.repo.caixa(tx, req.n_controlecaixa);
      if (!caixa || caixa.terminal_id !== terminal.id || caixa.status !== "open" || !caixa.e_de_hoje) {
        throw new ErroDoPdv(MSG_VENDA.caixaInvalido, 400);
      }
      // Trava o caixa ANTES de olhar a venda aberta: duas "nova venda" simultâneas se enfileiram.
      const numero = await this.repo.proximoNumero(tx, caixa.id);
      const aberta = await this.repo.vendaAbertaDoCaixa(tx, caixa.id);
      if (aberta) throw new ErroDoPdv(MSG_VENDA.jaExisteAberta(aberta.number), 409);
      const consumidor = await this.repo.consumidorFinal(tx);
      if (!consumidor) throw new ErroDoPdv("Cliente consumidor final não cadastrado.", 500);
      // Como o Delphi: operador e vendedor = operador do caixa (o n_codigooperador do corpo é ignorado).
      const saleId = await this.repo.inserirVenda(tx, {
        cashSessionId: caixa.id,
        number: numero,
        operatorId: caixa.operator_id,
        customerId: consumidor.id,
      });
      const cab = (await this.repo.cabecalho(tx, saleId))!;
      return {
        success: true,
        n_codigocupom: numero,
        str_codigocupom: String(numero).padStart(6, "0"),
        n_controlecaixa: caixa.id,
        d_data: cab.d_data,
        cliente: { codigo: consumidor.code, nome: consumidor.legal_name, documento: "", preferencia: "" },
        vendedor: { codigo: caixa.operator_code, nome: caixa.operator_name },
      };
    });
  }

  /** POST /venda/aberta — sempre devolve `venda`; sem venda, `Success:false` e cupom 0 (decisoes.md 3). */
  async aberta(sessao: SessaoDoOperador, req: VendaAbertaRequisicao): Promise<VendaAbertaResposta> {
    const caixa = await this.repo.caixa(this.db, req.N_ControleCaixa);
    const aberta =
      caixa && caixa.terminal_code === codigoDoTerminal(sessao) ? await this.repo.vendaAbertaDoCaixa(this.db, caixa.id) : null;
    if (!aberta) {
      return {
        success: true,
        statuscode: 200,
        msgerro: "",
        venda: { Success: false, StatusCode: 404, MsgErro: MSG_VENDA.semVendaAberta, Header: { N_CodigoCupom: 0 }, Itens: [] },
        totais: null,
      };
    }
    const [venda, cab, itens] = await Promise.all([
      this.repo.vendaPorId(this.db, aberta.id),
      this.repo.cabecalho(this.db, aberta.id),
      this.repo.itens(this.db, aberta.id),
    ]);
    return {
      success: true,
      statuscode: 200,
      msgerro: "",
      venda: {
        Success: true,
        StatusCode: 200,
        MsgErro: "",
        Header: {
          N_CodigoCupom: cab!.number,
          N_ControleCaixa: cab!.cash_session_id,
          D_Data: cab!.d_data,
          N_CodigoOperador: cab!.operator_code,
          N_CodigoVendedor: cab!.seller_code,
          NomeVendedor: cab!.seller_name,
          STR_CodigoCliente: cab!.customer_code,
          STR_Cliente: cab!.customer_name,
          STR_DoctoCliente: cab!.customer_tax_id ?? "",
          STR_PreferenciaCliente: preferenciaDoCliente(cab!.receipt_preference),
        },
        // public não guarda bytes da foto (só URL, no /produtos/pdv): foto_base64 vai "".
        Itens: itens.map((i) => montarItemAberta(i, undefined)),
      },
      totais: montarTotais(venda!),
    };
  }

  /** POST /venda/item/add — preço do cadastro; cada chamada cria uma linha nova. */
  adicionarItem(sessao: SessaoDoOperador, req: VendaItemAddRequisicao): Promise<VendaItemAddResposta> {
    return this.db.transaction(async (tx) => {
      const venda = await this.vendaTravada(tx, sessao, req.n_controlecaixa, req.n_codigocupom);
      const produto = await this.repo.produtoPorCodigo(tx, req.n_codigoproduto);
      if (!produto) throw new ErroDoPdv(MSG_VENDA.produtoNaoEncontrado(req.n_codigoproduto), 404);
      const quantidade = arredondarQuantidade(req.quantidade);
      if (quantidade <= 0) throw new ErroDoPdv("Quantidade deve ser maior que zero", 400);
      this.exigirQuantidadeDaUnidade(produto.is_fractional, produto.unit_symbol, quantidade);
      const linha = await this.repo.inserirItem(tx, venda.id, produto, quantidade);
      const atualizada = await this.totais.recalcular(tx, venda.id);
      const item = (await this.repo.item(tx, venda.id, linha))!;
      return { success: true, statusCode: 200, msgErro: "", item: montarItem(atualizada, item), totais: montarTotais(atualizada) };
    });
  }

  /** PUT /venda/item — nova quantidade TOTAL, ou estorno lógico (`estorno:"S"`). O `preco` é ignorado. */
  atualizarItem(sessao: SessaoDoOperador, req: VendaItemAtualizarRequisicao): Promise<VendaItemAtualizarResposta> {
    return this.db.transaction(async (tx) => {
      const venda = await this.vendaTravada(tx, sessao, req.n_controlecaixa, req.n_codigocupom);
      const item = await this.repo.item(tx, venda.id, req.n_itemproduto);
      if (!item || item.n_codigoproduto !== req.n_codigoproduto) throw new ErroDoPdv(MSG_VENDA.itemNaoEncontrado, 404);
      if (item.is_voided) throw new ErroDoPdv(MSG_VENDA.itemJaEstornado, 409);
      if (req.estorno === "S") {
        await this.liberacao.registrarUso(tx, {
          idLiberacao: numeroDaLiberacao(req.id_liberacao),
          codigoOperacao: OPERACAO.ESTORNAR_ITEM,
          sessao,
          cashSessionId: venda.cash_session_id,
          saleId: venda.id,
        });
        const op = await this.operadorDaSessao(tx, sessao);
        await this.repo.estornarItem(tx, item.id, op.id);
      } else {
        const quantidade = arredondarQuantidade(req.quantidade);
        if (quantidade <= 0) throw new ErroDoPdv("Quantidade deve ser maior que zero", 400);
        this.exigirQuantidadeDaUnidade(item.is_fractional, item.unit_symbol, quantidade);
        // Reduzir a quantidade é estorno parcial: mesma liberação do estorno de item (op. 31).
        // Sem isso, 1 UN de R$ 100 virava 0,001 sem supervisor. Aumentar continua livre.
        if (quantidade < Number(item.quantity)) {
          await this.liberacao.registrarUso(tx, {
            idLiberacao: numeroDaLiberacao(req.id_liberacao),
            codigoOperacao: OPERACAO.ESTORNAR_ITEM,
            sessao,
            cashSessionId: venda.cash_session_id,
            saleId: venda.id,
          });
        }
        await this.repo.alterarQuantidade(tx, item.id, quantidade);
      }
      const atualizada = await this.totais.recalcular(tx, venda.id);
      const depois = (await this.repo.item(tx, venda.id, item.line_number))!;
      return { success: true, statusCode: 200, msgErro: "", item: montarItem(atualizada, depois), totais: montarTotais(atualizada) };
    });
  }

  /** PUT /venda/desconto — ajuste geral rateado nos itens; acima do teto do nível pede liberação 32. */
  desconto(sessao: SessaoDoOperador, req: VendaDescontoRequisicao): Promise<VendaDescontoResposta> {
    return this.db.transaction(async (tx) => {
      const venda = await this.vendaTravada(tx, sessao, req.n_controlecaixa, req.n_codigocupom);
      const brutoCentavos = paraCentavos(venda.gross_total);
      const ajuste = montarAjuste(brutoCentavos, {
        operacao: req.tipo_operacao,
        tipo: req.tipo_desconto,
        percentual: req.n_desc_acre_porc_geral,
        valorCentavos: paraCentavos(req.n_desc_acre_dinh_geral),
      });
      if ("erro" in ajuste) throw new ErroDoPdv(ajuste.erro, 400);

      const op = await this.operadorDaSessao(tx, sessao);
      let lib: { authorizationId: number | null; releasedByOperatorId: number } | null = null;
      if (descontoAcimaDoTeto(brutoCentavos, ajuste, op.max_discount_percent)) {
        lib = await this.liberacao.registrarUso(tx, {
          idLiberacao: numeroDaLiberacao(req.id_liberacao),
          codigoOperacao: OPERACAO.DESCONTO_ACIMA_DO_TETO,
          sessao,
          cashSessionId: venda.cash_session_id,
          saleId: venda.id,
        });
      }

      const semAjuste = ajuste.percentualComSinal === 0 && ajuste.valorComSinalCentavos === 0;
      await this.repo.gravarAjuste(tx, venda.id, {
        tipo: ajuste.tipo,
        percentual: ajuste.tipo === "percent" ? ajuste.percentualComSinal : 0,
        valor: ajuste.tipo === "amount" ? paraReais(ajuste.valorComSinalCentavos) : 0,
        aplicouId: semAjuste ? null : op.id,
        liberouId: lib?.releasedByOperatorId ?? null,
        authorizationId: lib?.authorizationId ?? null,
      });
      const atualizada = await this.totais.recalcular(tx, venda.id);
      const itens = await this.repo.itens(tx, venda.id);
      const totais = montarTotais(atualizada);
      return {
        success: true,
        statuscode: 200,
        erro: "",
        desconto_aplicado: {
          n_controlecaixa: atualizada.cash_session_id,
          n_codigocupom: atualizada.number,
          n_desc_acre_porc_geral: atualizada.adjustment_percent,
          n_desc_acre_dinh_geral: atualizada.adjustment_amount,
        },
        totais,
        totais_recalculados: totais,
        itens: itens.filter((i) => !i.is_voided).map((i) => ({ ...montarItem(atualizada, i), success: true })),
      };
    });
  }

  /** POST /venda/estornar — cancela a venda; registra quem pediu e quem liberou (operação 30). */
  estornar(sessao: SessaoDoOperador, req: VendaEstornarRequisicao): Promise<VendaEstornarResposta> {
    return this.db.transaction(async (tx) => {
      const venda = await this.vendaTravada(tx, sessao, req.n_controlecaixa, req.n_codigocupom, false);
      if (venda.status === "cancelled") throw new ErroDoPdv(MSG_VENDA.jaEstornada, 409);
      const nfce = await this.repo.nfceValida(tx, venda.id);
      if (nfce) throw new ErroDoPdv(MSG_VENDA.nfceValida(nfce.number), 409);
      const tefs = await this.repo.tefAprovados(tx, venda.id);
      if (tefs.length > 0) throw new ErroDoPdv(MSG_VENDA.tefAprovado(tefs), 409);

      const lib = await this.liberacao.registrarUso(tx, {
        idLiberacao: numeroDaLiberacao(req.id_liberacao),
        codigoOperacao: OPERACAO.CANCELAR_VENDA,
        sessao,
        cashSessionId: venda.cash_session_id,
        saleId: venda.id,
      });
      const op = await this.operadorDaSessao(tx, sessao);
      // `releasedByOperatorId` é o ID INTERNO (`operators.id`), não o código da sessão.
      const liberador = await this.repo.operadorPorId(tx, lib.releasedByOperatorId);
      if (!liberador) throw new ErroDoPdv(MSG_VENDA.operadorNaoEncontrado(lib.releasedByOperatorId), 404);
      const motivo = req.motivo_cancelamento.trim();
      await this.repo.cancelar(tx, venda.id, {
        motivo,
        operatorId: op.id,
        releasedById: liberador.id,
        authorizationId: lib.authorizationId,
      });
      return {
        success: true,
        statusCode: 200,
        msgErro: "",
        n_controlecaixa: venda.cash_session_id,
        n_codigocupom: venda.number,
        operacao: "ESTORNO",
        n_codigooperador: op.code,
        n_codigooperador_liberacao: liberador.code,
        motivo_cancelamento: motivo,
      };
    });
  }

  /** POST /venda/cliente/atualizar — só antes de lançar pagamentos (o legado checava só no front). */
  atualizarCliente(sessao: SessaoDoOperador, req: VendaClienteAtualizarRequisicao): Promise<VendaClienteAtualizarResposta> {
    return this.db.transaction(async (tx) => {
      const venda = await this.vendaTravada(tx, sessao, req.n_controlecaixa, req.n_codigocupom);
      const cliente = await this.repo.clientePorCodigo(tx, req.codigo_cliente);
      if (!cliente) throw new ErroDoPdv(MSG_VENDA.clienteNaoEncontrado(req.codigo_cliente), 404);
      if (cliente.status !== "active") throw new ErroDoPdv(MSG_VENDA.clienteInativo(req.codigo_cliente), 400);
      if (cliente.id !== venda.customer_id && (await this.repo.contarPagamentos(tx, venda.id)) > 0) {
        throw new ErroDoPdv(MSG_VENDA.clienteComPagamentos, 409);
      }
      await this.repo.trocarCliente(tx, venda.id, cliente.id);
      return {
        success: true,
        statusCode: 200,
        msgErro: "",
        data: {
          mensagem: MSG_VENDA.clienteAtualizado,
          n_controlecaixa: venda.cash_session_id,
          n_codigocupom: venda.number,
          codigo_cliente: cliente.code,
        },
      };
    });
  }

  /**
   * CONTRATO (docs/api-convencoes.md): fecha a venda se os pagamentos cobrem o total. Idempotente:
   * venda já fechada devolve `jaEstavaFechada: true`. Pagamento insuficiente → 409. Usado pelo
   * `POST /venda/finalizar` e pelo `/nfce/emitir` (API-3), que passa a própria transação.
   * Não confere o terminal da sessão: quem chama já identificou a venda pelo caixa.
   */
  async finalizar(
    tx: Sql,
    p: { sessao: SessaoDoOperador; cashSessionId: number; saleNumber: number },
  ): Promise<{
    saleId: number;
    status: "closed";
    totalLiquidoCentavos: number;
    totalPagoCentavos: number;
    trocoCentavos: number;
    jaEstavaFechada: boolean;
  }> {
    const venda = await this.repo.vendaPorNumero(tx, p.cashSessionId, p.saleNumber, true);
    if (!venda) throw new ErroDoPdv(MSG_VENDA.naoEncontrada, 404);
    if (venda.status === "cancelled") throw new ErroDoPdv(MSG_VENDA.finalizarEstornada, 409);
    const resultado = (v: VendaRow, jaEstavaFechada: boolean) => ({
      saleId: v.id,
      status: "closed" as const,
      totalLiquidoCentavos: paraCentavos(v.net_total),
      totalPagoCentavos: paraCentavos(v.paid_total),
      trocoCentavos: paraCentavos(v.change_total),
      jaEstavaFechada,
    });
    if (venda.status === "closed") return resultado(venda, true);

    const atual = await this.totais.recalcular(tx, venda.id);
    if (atual.items_count === 0) throw new ErroDoPdv(MSG_VENDA.finalizarSemItens, 409);
    await this.exigirDescontoNoTeto(tx, atual);
    const falta = paraCentavos(atual.net_total) - (paraCentavos(atual.paid_total) - paraCentavos(atual.change_total));
    if (falta > 0) throw new ErroDoPdv(MSG_VENDA.finalizarFalta(falta), 409);
    await this.repo.fechar(tx, venda.id);
    return resultado(atual, false);
  }

  /**
   * Desconto geral sem liberação (op. 32) tem de caber no teto do nível de quem o aplicou, sobre
   * o bruto ATUAL: um R$ fixo que cabia ao ser aplicado passa do teto quando itens são estornados
   * ou reduzidos. Recusa (409) em vez de cortar o desconto sozinho — o operador reaplica e, se
   * precisar, o PUT /venda/desconto pede a liberação. Desconto liberado não é reavaliado.
   */
  private async exigirDescontoNoTeto(tx: Sql, v: VendaRow): Promise<void> {
    const ajuste: AjusteGeral = {
      tipo: v.adjustment_type,
      percentualComSinal: Number(v.adjustment_percent),
      valorComSinalCentavos: paraCentavos(v.adjustment_amount),
    };
    const bruto = paraCentavos(v.gross_total);
    if (percentualDeDesconto(bruto, ajuste) === 0) return;
    const reg = await this.repo.ajusteRegistrado(tx, v.id);
    if (reg?.liberou != null) return;
    const quem = await this.repo.operadorPorId(tx, reg?.aplicou ?? v.operator_id);
    const teto = quem?.max_discount_percent ?? null;
    if (teto !== null && descontoAcimaDoTeto(bruto, ajuste, teto)) {
      throw new ErroDoPdv(MSG_VENDA.descontoAcimaDoTeto(percentualDeDesconto(bruto, ajuste), Number(teto)), 409);
    }
  }

  /** Produto de unidade não fracionável (UN, PC) só aceita quantidade inteira (400). `aceitaFracao` vem do snapshot. */
  private exigirQuantidadeDaUnidade(aceitaFracao: boolean, unidade: string, quantidade: number): void {
    if (Number.isInteger(quantidade) || aceitaFracao) return;
    throw new ErroDoPdv(MSG_VENDA.quantidadeFracionada(unidade), 400);
  }

  /** POST /venda/finalizar (nova na V2). */
  async finalizarRota(sessao: SessaoDoOperador, req: VendaFinalizarRequisicao): Promise<VendaFinalizarResposta> {
    const r = await this.db.transaction(async (tx) => {
      await this.vendaTravada(tx, sessao, req.n_controlecaixa, req.n_codigocupom, false);
      return this.finalizar(tx, { sessao, cashSessionId: req.n_controlecaixa, saleNumber: req.n_codigocupom });
    });
    return {
      success: true,
      statuscode: 200,
      msgerro: r.jaEstavaFechada ? "Venda já estava finalizada." : "",
      n_controlecaixa: req.n_controlecaixa,
      n_codigocupom: req.n_codigocupom,
      status: "closed",
      total_liquido: paraReais(r.totalLiquidoCentavos),
      total_pago: paraReais(r.totalPagoCentavos),
      troco: paraReais(r.trocoCentavos),
    };
  }
}
