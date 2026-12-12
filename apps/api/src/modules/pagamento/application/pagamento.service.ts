import { Injectable } from "@nestjs/common";
import type {
  PagamentoLancado,
  VendaFormaPagtoAddRequisicao,
  VendaFormaPagtoAddResposta,
  VendaFormaPagtoCreditoVerificarRequisicao,
  VendaFormaPagtoCreditoVerificarResposta,
  VendaFormaPagtoDeleteRequisicao,
  VendaFormaPagtoDeleteResposta,
  VendaFormaPagtoEditRequisicao,
  VendaFormaPagtoEditResposta,
  VendaFormaPagtoListarRequisicao,
  VendaFormaPagtoListarResposta,
  VendaFormaPagtoPrazoRequisicao,
  VendaFormaPagtoPrazoResposta,
} from "@easypdv/shared";
import { codigoDoTerminal } from "../../../common/auth/terminal";
import type { SessaoDoOperador } from "../../../common/auth/token.service";
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import type { DbService, Sql } from "../../../db/db.service";
import { OPERACAO, numeroDaLiberacao, type Liberacao, type VendaService } from "../../venda/application/venda.service";
import type { TotaisVendaService } from "../../venda/application/totais-venda.service";
import { validarNovoPagamento } from "../../venda/domain/calculo-venda";
import { paraCentavos, paraReais } from "../../venda/domain/dinheiro";
import type { VendaRepository, VendaRow } from "../../venda/infrastructure/venda.repository";
import { avaliarCredito } from "../domain/credito";
import { comHora, dataLocal, diasEntre, somarDias } from "../domain/datas";
import { descricaoDcp, eCartao, eCheque, normalizarCodigoForma, parcelaNascePaga, rotuloDelivery, tPagDoCartao } from "../domain/formas";
import { gerarParcelas, redistribuir, strParcela, type ParcelaGerada } from "../domain/parcelas";
import type { ClienteCreditoRow, FormaRow, LancamentoRow, LinhaListagem, PagamentoRepository } from "../infrastructure/pagamento.repository";

export const MSG_PAGTO = {
  formaNaoEncontrada: (c: number) => `Forma de pagamento não encontrada: ${c}`,
  formaInativa: (c: number) => `Forma de pagamento inativa: ${c}`,
  tefPorOutraRota: "Cartão TEF é gravado pelo pinpad (/venda/tef/finalizar-transacao), não por esta rota.",
  exigeCliente: "Esta forma de pagamento exige um cliente identificado na venda.",
  contaObrigatoria: "Conta bancária obrigatória para esta forma de pagamento.",
  contaNaoEncontrada: (c: number) => `Conta bancária não encontrada: ${c}`,
  maxParcelas: (n: number) => `Esta forma de pagamento permite no máximo ${n} parcela(s).`,
  tipoNfceInvalido: (c: string) => `Forma fiscal do cupom especial inválida: ${c}`,
  donoCheque: "Informe o cliente dono do cheque.",
  dadosCheque: "Dados do cheque incompletos: informe banco, agência, conta e número do cheque.",
  bancoInvalido: (c: string) => `Banco do cheque inválido: ${c}`,
  contaChequeNaoEncontrada: (c: string) => `Conta do cheque não encontrada: ${c}`,
  clienteNaoEncontrado: (c: string) => `Cliente não encontrado: ${c}`,
  clienteEntrega: "Informe o cliente da entrega.",
  nomeEntrega: "Informe o nome do cliente da entrega.",
  enderecoEntrega: "Informe endereço e cidade da entrega.",
  cidadeInvalida: (c: string) => `Cidade inválida para a entrega: ${c}`,
  semEndereco: "Cliente sem endereço cadastrado para a entrega.",
  motoboy: (c: number) => `Motoboy não encontrado ou inativo: ${c}`,
  pagamentoNaoEncontrado: "Pagamento não encontrado na venda.",
  codigoAReceber: "Informe o n_codigoareceber do pagamento.",
  tefAprovadoExcluir: "Pagamento TEF aprovado: cancele a transação no pinpad antes de excluir o pagamento.",
  tefAprovadoEditar: "Pagamento TEF aprovado não pode ser editado.",
  dinheiroEditar: "Pagamento em dinheiro não pode ser editado: exclua e lance de novo.",
  dataInvalida: "Data de vencimento inválida.",
  excedeSaldo: "Valor maior que o restante a pagar. Esta forma de pagamento não permite troco.",
  adicionado: "Forma de pagamento adicionada com sucesso.",
  excluido: "Forma de pagamento excluída com sucesso.",
  editado: "Forma de pagamento alterada com sucesso.",
} as const;

/**
 * Pagamentos da venda: um lançamento (`sale_payments`) por chamada, com as parcelas
 * (`payment_installments`) geradas no servidor, e detalhes de cartão POS, cheque ou delivery.
 * Totais e troco da venda são recalculados na mesma transação.
 */
@Injectable()
export class PagamentoService {
  constructor(
    private readonly db: DbService,
    private readonly repo: PagamentoRepository,
    private readonly vendaRepo: VendaRepository,
    private readonly vendas: VendaService,
    private readonly totais: TotaisVendaService,
    private readonly liberacao: Liberacao,
  ) {}

  /** GET /venda/formapagto — um elemento por PARCELA; `ItemParcela` = n_itemformapagto (agrupa). */
  async listar(sessao: SessaoDoOperador, req: VendaFormaPagtoListarRequisicao): Promise<VendaFormaPagtoListarResposta> {
    const venda = await this.vendaRepo.vendaPorNumero(this.db, req.n_controlecaixa, req.n_codigocupom);
    if (!venda || venda.terminal_code !== codigoDoTerminal(sessao)) throw new ErroDoPdv("Venda não encontrada.", 404);
    const linhas = await this.repo.listar(this.db, venda.id);
    return { success: true, statuscode: 200, msgerro: "", data: linhas.map((l) => this.montarLinha(venda, l)) };
  }

  private montarLinha(venda: VendaRow, l: LinhaListagem): PagamentoLancado {
    const temCheque = l.chk_bank_code !== null;
    const linha: PagamentoLancado = {
      base: {
        N_ControleCaixa: venda.cash_session_id,
        N_CodigoCupom: venda.number,
        N_Cod_FormaPagto: l.method_code,
        N_ItemFormaPagto: l.line_number,
        Valor: l.inst_amount,
        STR_DescFormaPagto: l.method_name,
        N_CodigoAReceber: l.receivable_code ?? "",
      },
      parcelamento: {
        ItemParcela: l.line_number,
        StrParcela: strParcela(l.installment_number, l.installments_total),
        Prazo: l.term_days,
        DataVencimento: comHora(l.due_date),
        NumeroDocumento: l.document_number ?? "",
        NumeroDocumentoDigito: l.document_check_digit ?? "",
        NossoNumero: l.bank_slip_number ?? "",
      },
      banco: temCheque
        ? {
            CodContaBancaria: 0,
            CodigoBanco: l.chk_bank_code ?? "",
            Agencia: l.chk_branch ?? "",
            Conta: l.chk_account ?? "",
            NomeBanco: l.chk_bank_name ?? "",
            CodigoConta: l.chk_account_code ?? "",
          }
        : {
            CodContaBancaria: l.cba_code ?? 0,
            CodigoBanco: l.cba_bank_code ?? "",
            Agencia: l.cba_branch ?? "",
            Conta: l.cba_account ?? "",
            NomeBanco: l.cba_bank_name ?? "",
            CodigoConta: "",
          },
      tef: {
        NSU: l.card_nsu ?? "",
        Autorizacao: l.card_authorization ?? "",
        IDAdquirente: l.card_acquirer_code ?? "",
        CodigoDCP: l.card_dcp ?? 0,
        DescricaoDCP: descricaoDcp(l.card_dcp),
        OperadoraCartao: l.card_brand ?? "",
        Adquirente: l.card_acquirer_name ?? "",
        CodPixE2E: l.card_pix_e2e ?? "",
        TefVinculado: l.tef_vinculado !== null ? String(l.tef_vinculado) : "",
      },
    };
    if (temCheque) linha.cheque = { CodigoClienteDonoCH: l.chk_owner_code ?? "", ClienteDonoCH: l.chk_owner_name ?? "" };
    if (l.dl_label !== null) {
      const endereco = [l.dl_street, l.dl_number].filter(Boolean).join(", ");
      linha.delivery = {
        Observacao: l.dl_notes ?? "",
        FormaPagtoTexto: l.dl_label,
        ValorParaTroco: l.dl_change ?? 0,
        Entrega: endereco,
        ValorEntrega: l.dl_fee ?? 0,
        CodigoMotoboy: l.dl_driver_code ?? 0,
        NomeMotoboy: l.dl_driver_name ?? "",
        TotalFrete: venda.freight_total,
        Status: l.dl_status ?? "",
        StatusTexto: STATUS_ENTREGA[l.dl_status ?? ""] ?? "",
        Cliente: {
          CodigoCliente: l.dl_customer_code ?? "",
          NomeCliente: l.dl_customer_name ?? "",
          Documento: l.dl_customer_tax_id ?? "",
          TipoDocto: l.dl_person_type === "company" ? "CNPJ" : "CPF",
          Endereco: l.dl_street ?? "",
          Numero: l.dl_number ?? "",
          Bairro: l.dl_district ?? "",
          Complemento: l.dl_complement ?? "",
          Cep: l.dl_zip ?? "",
          CodigoCidade: l.dl_city_code !== null ? String(l.dl_city_code) : "",
          Cidade: l.dl_city_name ?? "",
          Estado: l.dl_state ?? "",
        },
      };
    }
    return linha;
  }

  /** POST /venda/formapagto/add. */
  adicionar(sessao: SessaoDoOperador, req: VendaFormaPagtoAddRequisicao): Promise<VendaFormaPagtoAddResposta> {
    return this.db.transaction(async (tx) => {
      const { base, parcelamento: parc, banco, cheque, tef, delivery } = req;
      const venda = await this.vendas.vendaTravada(tx, sessao, base.N_ControleCaixa, base.N_CodigoCupom);
      const codigo = normalizarCodigoForma(base.N_Cod_FormaPagto);
      const forma = await this.repo.formaPorCodigo(tx, codigo);
      if (!forma) throw new ErroDoPdv(MSG_PAGTO.formaNaoEncontrada(base.N_Cod_FormaPagto), 404);
      if (!forma.is_active) throw new ErroDoPdv(MSG_PAGTO.formaInativa(base.N_Cod_FormaPagto), 400);
      if (forma.kind === "card_tef") throw new ErroDoPdv(MSG_PAGTO.tefPorOutraRota, 400);

      const ehDelivery = forma.kind === "delivery" && delivery.FoiInformado;
      const taxaCentavos = ehDelivery ? paraCentavos(delivery.TaxaEntrega) : 0;
      // O lançamento de delivery cobra também a taxa de entrega, que entra no total da venda.
      const valorCentavos = paraCentavos(base.Valor) + taxaCentavos;
      const saldo = paraCentavos(venda.net_total) + taxaCentavos - (paraCentavos(venda.paid_total) - paraCentavos(venda.change_total));
      const problema = validarNovoPagamento(saldo, valorCentavos, forma.allows_change);
      if (problema) throw new ErroDoPdv(problema, saldo <= 0 ? 409 : 400);

      const op = await this.vendas.operadorDaSessao(tx, sessao);
      const cliente = (await this.repo.clientePorId(tx, venda.customer_id))!;
      if (forma.requires_customer && forma.kind !== "third_party_check" && cliente.is_final_consumer) {
        throw new ErroDoPdv(MSG_PAGTO.exigeCliente, 400);
      }

      let contaId: number | null = null;
      if (banco.CodContaBancaria > 0) {
        const conta = await this.repo.contaDaEmpresa(tx, banco.CodContaBancaria);
        if (!conta) throw new ErroDoPdv(MSG_PAGTO.contaNaoEncontrada(banco.CodContaBancaria), 404);
        contaId = conta.id;
      } else if (forma.requires_bank_account) {
        throw new ErroDoPdv(MSG_PAGTO.contaObrigatoria, 400);
      }

      // Crédito do cliente (formas a prazo): fora do limite, registra a liberação 26 (decisoes.md 8).
      const autorizacaoId = forma.requires_customer
        ? await this.liberarCredito(tx, sessao, venda, cliente, {
            kind: forma.kind,
            valorCentavos,
            jaEmUsoDesteLancamentoCentavos: 0,
            idLiberacao: req.id_liberacao,
          })
        : null;

      const { hoje } = await this.repo.hoje(tx);
      const cartao = eCartao(forma.kind);
      if (parc.Parcelas > Math.max(forma.max_installments, 1)) throw new ErroDoPdv(MSG_PAGTO.maxParcelas(forma.max_installments), 400);
      const parcelas: ParcelaGerada[] = cartao
        ? [{ numero: 1, entrada: false, valorCentavos, vencimento: hoje, prazoDias: 0 }]
        : gerarParcelas({
            valorCentavos,
            parcelas: parc.Parcelas,
            ativarEntrada: parc.FoiInformado && parc.AtivarEntrada,
            prazoDiasEntrada: parc.PrazoDiasEntrada,
            dataEntrada: parc.FoiInformado ? dataLocal(parc.DataEntradaISO) : null,
            prazoDias: parc.PrazoDias,
            // Sem o parcelamento informado, a data vem do front legado em UTC: vale a do servidor.
            dataVencimento: parc.FoiInformado ? dataLocal(parc.DataVencimento) : null,
            manterMesmoDiaMes: parc.ManterMesmoDiaMes,
            hoje,
          });

      const tPag = await this.tPagDoLancamento(tx, forma, base.FormaPagtoCupomEspecial, tef.CodigoDCP);
      const primeira = parcelas.find((p) => !p.entrada) ?? parcelas[0];
      const lanc = await this.repo.inserirLancamento(tx, {
        saleId: venda.id,
        methodId: forma.rec_id,
        semCodigoAReceber: forma.kind === "special_coupon",
        amount: paraReais(valorCentavos),
        installments: cartao ? parc.Parcelas : parcelas.length,
        termDays: primeira.prazoDias,
        hasDownPayment: parcelas.some((p) => p.entrada),
        keepSameDay: parc.ManterMesmoDiaMes && parc.PrazoDias === 30,
        tPag,
        companyBankAccountId: contaId,
        releaseAuthorizationId: autorizacaoId,
        operatorId: op.id,
      });
      await this.repo.inserirParcelas(
        tx,
        lanc.id,
        parcelas.map((p) => ({ numero: p.numero, entrada: p.entrada, valor: paraReais(p.valorCentavos), prazoDias: p.prazoDias, vencimento: p.vencimento, documento: null })),
        parcelaNascePaga(forma.kind),
      );

      if (cartao) await this.gravarCartaoPos(tx, lanc.id, req);
      if (eCheque(forma.kind)) await this.gravarCheque(tx, lanc.id, forma, cliente.id, req);
      if (ehDelivery) await this.gravarDelivery(tx, lanc.id, venda, taxaCentavos, valorCentavos, req);

      await this.totais.recalcular(tx, venda.id);
      return {
        success: true,
        statuscode: 200,
        msgerro: "",
        n_controlecaixa: venda.cash_session_id,
        n_codigocupom: venda.number,
        n_cod_formapagto: forma.rec_code,
        str_descformapagto: forma.rec_name,
        valor: paraReais(valorCentavos),
        parcelas: cartao ? parc.Parcelas : parcelas.length,
        prazodias: primeira.prazoDias,
        datavencimento: comHora(primeira.vencimento),
        n_itemformapagto: lanc.line_number,
        n_codigoareceber: lanc.receivable_code ?? "",
      };
    });
  }

  /**
   * Avaliação de crédito das formas a prazo (add e edit): recusa sem liberação possível (400);
   * fora do limite/bloqueado, consome a liberação 26 — sem `id_liberacao`, o `LiberacaoService`
   * devolve 403 quando o operador não tem nível (é o sinal para o web pedir a senha).
   * `jaEmUsoDesteLancamentoCentavos`: parcelas em aberto do próprio lançamento em edição, que já
   * estão no crédito em uso e não podem contar duas vezes.
   */
  private async liberarCredito(
    tx: Sql,
    sessao: SessaoDoOperador,
    venda: VendaRow,
    cliente: ClienteCreditoRow,
    p: { kind: string; valorCentavos: number; jaEmUsoDesteLancamentoCentavos: number; idLiberacao: string | undefined },
  ): Promise<number | null> {
    const idLib = numeroDaLiberacao(p.idLiberacao);
    const emUso = paraCentavos(await this.repo.creditoEmUso(tx, cliente.id)) - p.jaEmUsoDesteLancamentoCentavos;
    const credito = avaliarCredito({
      formaExigeCliente: true,
      consumidorFinal: cliente.is_final_consumer,
      clienteAtivo: cliente.status === "active",
      situacao: cliente.credit_status,
      limiteCentavos: paraCentavos(cliente.credit_limit),
      emUsoCentavos: Math.max(0, emUso),
      valorCentavos: p.valorCentavos,
      liberacaoInformada: idLib !== null,
    });
    if (!credito.autorizado && !credito.precisa_confirmacao && p.kind !== "third_party_check") {
      throw new ErroDoPdv(credito.mensagem, 400);
    }
    if (!credito.precisa_confirmacao && idLib === null) return null;
    const lib = await this.liberacao.registrarUso(tx, {
      idLiberacao: idLib,
      codigoOperacao: OPERACAO.LIBERACAO_CREDITO,
      sessao,
      cashSessionId: venda.cash_session_id,
      saleId: venda.id,
    });
    return lib.authorizationId;
  }

  private async tPagDoLancamento(tx: Sql, forma: FormaRow, cupomEspecial: number, dcp: number): Promise<string | null> {
    if (forma.kind === "special_coupon" && cupomEspecial > 0) {
      const codigo = String(cupomEspecial).padStart(2, "0");
      if (!(await this.repo.tipoNfceExiste(tx, codigo))) throw new ErroDoPdv(MSG_PAGTO.tipoNfceInvalido(codigo), 400);
      return codigo;
    }
    if (eCartao(forma.kind)) return tPagDoCartao(dcp || null);
    return forma.nfce_payment_type_code ?? forma.rec_nfce_payment_type_code;
  }

  private async gravarCartaoPos(tx: Sql, paymentId: number, req: VendaFormaPagtoAddRequisicao): Promise<void> {
    const { tef, parcelamento } = req;
    const adq = tef.IDAdquirente ? await this.repo.adquirentePorCodigo(tx, tef.IDAdquirente) : null;
    const bandeira = adq && tef.CodigoOpCartao > 0 ? await this.repo.bandeira(tx, adq.id, tef.CodigoOpCartao) : null;
    const dcp = tef.CodigoDCP > 0 ? tef.CodigoDCP : null;
    const plano = bandeira && dcp ? await this.repo.plano(tx, bandeira.id, dcp, parcelamento.Parcelas) : null;
    await this.repo.inserirCartao(tx, {
      paymentId,
      entryMode: tef.TefPos === "0" ? "tef" : "pos",
      acquirerId: adq?.id ?? null,
      brandId: bandeira?.id ?? null,
      planId: plano?.id ?? null,
      dcp,
      brandName: tef.Bandeira ?? bandeira?.name ?? null,
      nsu: (tef.NSU || tef.CvDocNsu || "").trim() || null,
      authorization: tef.Autorizacao.trim() || null,
    });
  }

  private async gravarCheque(tx: Sql, paymentId: number, forma: FormaRow, clienteDaVendaId: number, req: VendaFormaPagtoAddRequisicao): Promise<void> {
    const { banco, cheque } = req;
    let donoId = clienteDaVendaId;
    if (forma.kind === "third_party_check") {
      if (!cheque.ClienteDonoCH.trim()) throw new ErroDoPdv(MSG_PAGTO.donoCheque, 400);
      const dono = await this.repo.clientePorCodigo(tx, cheque.ClienteDonoCH.trim());
      if (!dono) throw new ErroDoPdv(MSG_PAGTO.clienteNaoEncontrado(cheque.ClienteDonoCH), 404);
      donoId = dono.id;
    }
    const bancoCod = banco.CodigoBanco.trim().padStart(3, "0");
    if (!banco.CodigoBanco.trim() || !banco.Agencia.trim() || !cheque.Conta.trim() || !cheque.NumeroCheque.trim()) {
      throw new ErroDoPdv(MSG_PAGTO.dadosCheque, 400);
    }
    if (!(await this.repo.bancoExiste(tx, bancoCod))) throw new ErroDoPdv(MSG_PAGTO.bancoInvalido(banco.CodigoBanco), 400);
    const comp = /^\d{3}$/.test(cheque.Comp.trim()) ? cheque.Comp.trim() : "018";
    const dadosConta = {
      bank: bancoCod,
      branch: banco.Agencia.trim(),
      branchDigit: banco.Digito.trim() || null,
      account: cheque.Conta.trim(),
      clearing: comp,
      c1: cheque.C1.trim() || null,
    };
    let contaId: number | null = null;
    if (cheque.StatusConta === "INSERT") {
      contaId = await this.repo.inserirContaDoCliente(tx, { customerId: donoId, ...dadosConta });
    } else if (banco.CodigoConta.trim()) {
      const conta = await this.repo.contaDoCliente(tx, banco.CodigoConta.trim());
      if (!conta) throw new ErroDoPdv(MSG_PAGTO.contaChequeNaoEncontrada(banco.CodigoConta), 404);
      contaId = conta.id;
      if (cheque.StatusConta === "UPDATE") await this.repo.atualizarContaDoCliente(tx, conta.id, dadosConta);
    }
    await this.repo.inserirCheque(tx, {
      paymentId,
      accountId: contaId,
      ownerId: donoId,
      bank: bancoCod,
      branch: dadosConta.branch,
      branchDigit: dadosConta.branchDigit,
      account: dadosConta.account,
      clearing: comp,
      number: cheque.NumeroCheque.trim(),
      c1: dadosConta.c1,
      c2: cheque.C2.trim() || null,
      c3: cheque.C3.trim() || null,
    });
  }

  /** Delivery: cria/edita/usa o cliente e o endereço, troca o cliente da venda e soma a taxa ao frete. */
  private async gravarDelivery(
    tx: Sql,
    paymentId: number,
    venda: VendaRow,
    taxaCentavos: number,
    valorCentavos: number,
    req: VendaFormaPagtoAddRequisicao,
  ): Promise<void> {
    const d = req.delivery;
    const telefone = d.Telefone.replace(/\D/g, "");
    const telefoneValido = /^\d{10,11}$/.test(telefone) ? telefone : null;
    const endereco = async () => {
      if (!d.Endereco.trim() || !d.CodigoCidade.trim()) throw new ErroDoPdv(MSG_PAGTO.enderecoEntrega, 400);
      const cidade = Number(d.CodigoCidade);
      if (!Number.isInteger(cidade) || !(await this.repo.cidadeExiste(tx, cidade))) throw new ErroDoPdv(MSG_PAGTO.cidadeInvalida(d.CodigoCidade), 400);
      return {
        street: d.Endereco.trim(),
        number: d.NumeroEndereco.trim() || null,
        complement: d.Complemento.trim() || null,
        district: d.Bairro.trim() || null,
        city: cidade,
      };
    };

    let clienteId: number;
    let enderecoId: number;
    if (d.StatusCliente === "INSERT") {
      if (!d.NomeCliente.trim()) throw new ErroDoPdv(MSG_PAGTO.nomeEntrega, 400);
      const e = await endereco();
      clienteId = await this.repo.criarCliente(tx, d.NomeCliente.trim().toUpperCase());
      enderecoId = await this.repo.inserirEndereco(tx, clienteId, { ...e, phone: telefoneValido });
    } else {
      const codigo = d.CodigoCliente.trim();
      const cliente = codigo ? await this.repo.clientePorCodigo(tx, codigo) : await this.repo.clientePorId(tx, venda.customer_id);
      if (codigo && !cliente) throw new ErroDoPdv(MSG_PAGTO.clienteNaoEncontrado(codigo), 404);
      if (!cliente || cliente.is_final_consumer) throw new ErroDoPdv(MSG_PAGTO.clienteEntrega, 400);
      clienteId = cliente.id;
      const atual = await this.repo.enderecoPadrao(tx, clienteId);
      if (d.StatusCliente === "EDIT") {
        if (d.NomeCliente.trim()) await this.repo.renomearCliente(tx, clienteId, d.NomeCliente.trim().toUpperCase());
        const e = await endereco();
        if (atual) {
          await this.repo.atualizarEndereco(tx, atual.id, e);
          enderecoId = atual.id;
        } else {
          enderecoId = await this.repo.inserirEndereco(tx, clienteId, { ...e, phone: telefoneValido });
        }
      } else {
        if (!atual) throw new ErroDoPdv(MSG_PAGTO.semEndereco, 400);
        enderecoId = atual.id;
      }
    }
    if (telefoneValido) await this.repo.garantirTelefone(tx, clienteId, telefoneValido);

    let motoboyId: number | null = null;
    if (d.CodigoMotoboy > 0) {
      const m = await this.repo.motoboy(tx, d.CodigoMotoboy);
      if (!m) throw new ErroDoPdv(MSG_PAGTO.motoboy(d.CodigoMotoboy), 404);
      motoboyId = m.id;
    }
    const loja = d.CodigoLoja > 0 ? await this.repo.lojaPorCodigo(tx, d.CodigoLoja) : null;
    const pago = paraCentavos(d.ValorPago);
    await this.repo.inserirDelivery(tx, {
      paymentId,
      saleId: venda.id,
      storeId: loja?.id ?? venda.store_id,
      customerId: clienteId,
      addressId: enderecoId,
      driverId: motoboyId,
      phone: telefoneValido,
      fee: paraReais(taxaCentavos),
      tendered: paraReais(pago),
      change: paraReais(Math.max(0, paraCentavos(d.ValorParaTroco) || pago - valorCentavos)),
      label: rotuloDelivery(d.FormaPagtoTexto),
      notes: d.Observacao.trim() || null,
    });
    await this.repo.trocarClienteDaVenda(tx, venda.id, clienteId);
    await this.repo.recalcularFrete(tx, venda.id);
  }

  /** POST /venda/formapagto/delete — apaga o lançamento inteiro (parcelas e detalhes em cascata). */
  excluir(sessao: SessaoDoOperador, req: VendaFormaPagtoDeleteRequisicao): Promise<VendaFormaPagtoDeleteResposta> {
    return this.db.transaction(async (tx) => {
      const venda = await this.vendas.vendaTravada(tx, sessao, req.n_controlecaixa, req.n_codigocupom);
      let lanc: LancamentoRow;
      try {
        lanc = await this.lancamentoDoPedido(tx, venda.id, req.n_itemformapagto, req.n_codigoareceber);
      } catch (e) {
        // Paridade: o front legado faz cancelar-transacao → delete. O cancelamento TEF já tirou o
        // lançamento da venda; reconhecido pelo código a receber, o delete responde sucesso.
        const codigo = req.n_codigoareceber.trim();
        const jaRemovido = e instanceof ErroDoPdv && e.status === 404 && codigo !== "" && (await this.repo.removidoPorCancelamentoTef(tx, venda.id, codigo));
        if (!jaRemovido) throw e;
        return {
          success: true,
          statuscode: 200,
          msgerro: "",
          operacao: "EXCLUSAO",
          n_controlecaixa: venda.cash_session_id,
          n_codigocupom: venda.number,
          n_itemformapagto: req.n_itemformapagto,
          n_cod_formapagto: req.n_cod_formapagto,
          n_codigoareceber: codigo,
        };
      }
      if (lanc.tef_aprovado) throw new ErroDoPdv(MSG_PAGTO.tefAprovadoExcluir, 409);
      await this.repo.excluir(tx, lanc.id);
      if (lanc.tem_delivery) await this.repo.recalcularFrete(tx, venda.id);
      await this.totais.recalcular(tx, venda.id);
      return {
        success: true,
        statuscode: 200,
        msgerro: "",
        operacao: "EXCLUSAO",
        n_controlecaixa: venda.cash_session_id,
        n_codigocupom: venda.number,
        n_itemformapagto: lanc.line_number,
        n_cod_formapagto: lanc.method_code,
        n_codigoareceber: lanc.receivable_code ?? "",
      };
    });
  }

  private async lancamentoDoPedido(tx: Sql, saleId: number, linha: number, codigoAReceber: string) {
    const lanc = await this.repo.lancamento(tx, saleId, linha);
    if (!lanc) throw new ErroDoPdv(MSG_PAGTO.pagamentoNaoEncontrado, 404);
    const codigo = codigoAReceber.trim();
    if (codigo === "" && lanc.receivable_code !== null) throw new ErroDoPdv(MSG_PAGTO.codigoAReceber, 400);
    if (codigo !== "" && lanc.receivable_code !== codigo) throw new ErroDoPdv(MSG_PAGTO.pagamentoNaoEncontrado, 404);
    return lanc;
  }

  /**
   * POST /venda/formapagto/edit — o corpo não diz a parcela: com 1 parcela edita a parcela; com
   * várias, o valor é redistribuído e os vencimentos são deslocados para o novo 1º vencimento.
   */
  editar(sessao: SessaoDoOperador, req: VendaFormaPagtoEditRequisicao): Promise<VendaFormaPagtoEditResposta> {
    return this.db.transaction(async (tx) => {
      const venda = await this.vendas.vendaTravada(tx, sessao, req.N_ControleCaixa, req.N_CodigoCupom);
      const lanc = await this.lancamentoDoPedido(tx, venda.id, req.N_ItemFormaPagto, req.N_CodigoAReceber);
      if (lanc.kind === "cash") throw new ErroDoPdv(MSG_PAGTO.dinheiroEditar, 400);
      if (lanc.tef_aprovado) throw new ErroDoPdv(MSG_PAGTO.tefAprovadoEditar, 409);
      const vencimento = dataLocal(req.DataVencimento);
      if (!vencimento) throw new ErroDoPdv(MSG_PAGTO.dataInvalida, 400);

      let contaId: number | null | undefined;
      if (req.CodContaBancaria !== undefined && req.CodContaBancaria !== null) {
        if (req.CodContaBancaria === 0) contaId = null;
        else {
          const conta = await this.repo.contaDaEmpresa(tx, req.CodContaBancaria);
          if (!conta) throw new ErroDoPdv(MSG_PAGTO.contaNaoEncontrada(req.CodContaBancaria), 404);
          contaId = conta.id;
        }
      }

      const valorCentavos = paraCentavos(req.Valor);
      if (!lanc.allows_change) {
        // Quanto os OUTROS lançamentos já cobrem; esta forma não pode passar do resto.
        const cobertoPorOutros = paraCentavos(venda.paid_total) - paraCentavos(venda.change_total) - paraCentavos(lanc.amount);
        if (valorCentavos > paraCentavos(venda.net_total) - cobertoPorOutros) throw new ErroDoPdv(MSG_PAGTO.excedeSaldo, 400);
      }
      const { hoje } = await this.repo.hoje(tx);
      const parcelas = await this.repo.parcelas(tx, lanc.id);

      // Mesma regra de crédito do add (decisoes.md 8): editar um fiado para cima do limite exige a
      // liberação 26. O valor antigo deste lançamento sai do crédito em uso (é ele que muda).
      let autorizacaoId: number | null | undefined;
      if (lanc.requires_customer) {
        const cliente = (await this.repo.clientePorId(tx, venda.customer_id))!;
        const emAbertoDeste = parcelas.filter((p) => p.status === "open").reduce((s, p) => s + paraCentavos(p.amount), 0);
        autorizacaoId = await this.liberarCredito(tx, sessao, venda, cliente, {
          kind: lanc.kind,
          valorCentavos,
          jaEmUsoDesteLancamentoCentavos: emAbertoDeste,
          idLiberacao: req.id_liberacao,
        });
      }

      const valores = redistribuir(valorCentavos, parcelas.length);
      const deslocamento = diasEntre(parcelas[0].due_date, vencimento);
      const documento = req.NumeroDocumento.trim() || null;
      for (const [k, p] of parcelas.entries()) {
        const novo = somarDias(p.due_date, deslocamento);
        await this.repo.atualizarParcela(tx, p.id, {
          valor: paraReais(valores[k]),
          vencimento: novo,
          prazoDias: Math.max(0, diasEntre(hoje, novo)),
          documento: k === 0 ? documento : null,
        });
      }
      await this.repo.atualizarLancamento(tx, lanc.id, {
        valor: paraReais(valorCentavos),
        prazoDias: Math.max(0, diasEntre(hoje, vencimento)),
        contaId,
        // Só troca a liberação gravada quando esta edição consumiu uma.
        ...(autorizacaoId ? { releaseAuthorizationId: autorizacaoId } : {}),
      });
      const v = await this.totais.recalcular(tx, venda.id);
      if (!lanc.allows_change && paraCentavos(v.paid_total) - paraCentavos(v.change_total) > paraCentavos(v.net_total)) {
        throw new ErroDoPdv(MSG_PAGTO.excedeSaldo, 400);
      }
      return {
        success: true,
        statuscode: 200,
        msgerro: "",
        n_controlecaixa: venda.cash_session_id,
        n_codigocupom: venda.number,
        n_itemformapagto: lanc.line_number,
        n_codigoareceber: lanc.receivable_code ?? "",
        valor: paraReais(valorCentavos),
        datavencimento: comHora(vencimento),
        numerodocumento: req.NumeroDocumento,
        ...(req.CodContaBancaria !== undefined && req.CodContaBancaria !== null ? { codcontabancaria: req.CodContaBancaria } : {}),
      };
    });
  }

  /** POST /venda/formapagto/prazo — prazo e parcelas padrão (forma, ou cliente se a forma não trava). */
  async prazo(req: VendaFormaPagtoPrazoRequisicao): Promise<VendaFormaPagtoPrazoResposta> {
    const forma = await this.repo.formaPorCodigo(this.db, normalizarCodigoForma(req.n_cod_forma_pagto));
    if (!forma) throw new ErroDoPdv(MSG_PAGTO.formaNaoEncontrada(req.n_cod_forma_pagto), 404);
    const cliente = req.str_codigocliente ? await this.repo.clientePorCodigo(this.db, req.str_codigocliente) : null;
    const usaCliente = !!cliente && !cliente.is_final_consumer && !forma.locks_installments;
    const { agora } = await this.repo.hoje(this.db);
    return {
      success: true,
      statuscode: 200,
      msgerro: "",
      data: {
        prazo: (usaCliente ? cliente!.default_term_days : null) ?? forma.default_term_days,
        qtde_parcelas: (usaCliente ? cliente!.default_installments : null) ?? forma.default_installments,
        data_hoje: agora,
        ativa_forma_cad: forma.locks_installments,
      },
    };
  }

  /** POST /venda/formapagto/credito/verificar. */
  async verificarCredito(
    sessao: SessaoDoOperador,
    req: VendaFormaPagtoCreditoVerificarRequisicao,
  ): Promise<VendaFormaPagtoCreditoVerificarResposta> {
    const venda = await this.vendaRepo.vendaPorNumero(this.db, req.n_controlecaixa, req.n_codigocupom);
    if (!venda || venda.terminal_code !== codigoDoTerminal(sessao)) throw new ErroDoPdv("Venda não encontrada.", 404);
    const forma = await this.repo.formaPorCodigo(this.db, normalizarCodigoForma(req.n_cod_forma_pagto));
    if (!forma) throw new ErroDoPdv(MSG_PAGTO.formaNaoEncontrada(req.n_cod_forma_pagto), 404);
    const cliente = await this.repo.clientePorCodigo(this.db, req.str_codigocliente);
    if (!cliente) throw new ErroDoPdv(MSG_PAGTO.clienteNaoEncontrado(req.str_codigocliente), 404);
    const r = avaliarCredito({
      formaExigeCliente: forma.requires_customer,
      consumidorFinal: cliente.is_final_consumer,
      clienteAtivo: cliente.status === "active",
      situacao: cliente.credit_status,
      limiteCentavos: paraCentavos(cliente.credit_limit),
      emUsoCentavos: paraCentavos(await this.repo.creditoEmUso(this.db, cliente.id)),
      valorCentavos: paraCentavos(req.valor_validar),
      liberacaoInformada: req.id_liberacao !== undefined,
    });
    return { success: true, statuscode: 200, msgerro: "", data: r };
  }
}

const STATUS_ENTREGA: Record<string, string> = {
  pending: "AGUARDANDO",
  dispatched: "SAIU PARA ENTREGA",
  delivered: "ENTREGUE",
  cancelled: "CANCELADA",
};
