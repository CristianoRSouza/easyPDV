import { Injectable, Logger } from "@nestjs/common";
import type {
  PinpadBody,
  TefAtivarPinpadRequisicao,
  TefAtivarPinpadResposta,
  TefCancelarTransacaoRequisicao,
  TefCancelarTransacaoResposta,
  TefEventosRequisicao,
  TefEventosResposta,
  TefFinalizarTransacaoRequisicao,
  TefFinalizarTransacaoResposta,
  TefReimprimirComprovanteRequisicao,
  TefReimprimirComprovanteResposta,
} from "@easypdv/shared";
import { codigoDoTerminal } from "../../../common/auth/terminal";
import type { SessaoDoOperador } from "../../../common/auth/token.service";
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import { MSG_SEM_EMITENTE } from "../../loja/domain/emitente";
import type { DbService, Sql } from "../../../db/db.service";
import type { Impressora } from "../../impressao/domain/impressora";
import { tPagDoCartao } from "../../pagamento/domain/formas";
import type { PagamentoRepository } from "../../pagamento/infrastructure/pagamento.repository";
import type { TotaisVendaService } from "../../venda/application/totais-venda.service";
import type { VendaService } from "../../venda/application/venda.service";
import { validarNovoPagamento } from "../../venda/domain/calculo-venda";
import { formatarReais, paraCentavos, paraReais } from "../../venda/domain/dinheiro";
import type { VendaRepository } from "../../venda/infrastructure/venda.repository";
import { adquirenteDoPayload, EVENTO_TEF, linhasDoComprovante, mapearTipoTransacao, normalizarNsu, statusAposEvento } from "../domain/tef";
import type { TefRepository, TransacaoTefRow, VendaDoPagamentoRow } from "../infrastructure/tef.repository";

export const MSG_TEF = {
  configuracao: (loja: number, terminal: number) => `Configuração TEF não encontrada para a loja ${loja} e o terminal ${terminal}.`,
  nsuInvalido: "NSU inválido: informe só dígitos.",
  tipoInvalido: (t: string) => `Tipo de transação TEF inválido: ${t}`,
  outraVenda: (nsu: string) => `NSU ${nsu} já está registrado em outra venda.`,
  jaCancelada: (nsu: string) => `Transação TEF NSU ${nsu} já foi cancelada.`,
  conciliacao: (msg: string, nsu: string) => `${msg} A autorização TEF (NSU ${nsu}) ficou registrada para conciliação.`,
  semComprovante: (nsu: string) => `Comprovante não encontrado para o NSU ${nsu}.`,
  terminalNaoEncontrado: (c: number) => `Terminal não encontrado: ${c}`,
  valorDivergente: (nsu: string, gravado: string, informado: string) =>
    `NSU ${nsu} já está registrado com o valor ${gravado}, diferente do informado (${informado}). Confira a transação no administrativo TEF.`,
  vendaFechada: (nsu: string, cupom: number) =>
    `Transação TEF NSU ${nsu} cancelada no cartão, mas a venda ${cupom} já está finalizada: o pagamento continua na venda. Cancele a venda (e a NFC-e) para estornar.`,
  ok: "",
} as const;

/** O que o cancelamento/desfazimento de uma transação TEF fez com o pagamento da venda. */
interface EfeitoCancelamento {
  /** Número do cupom quando a venda já estava fechada (pagamento mantido, sinalizar). */
  vendaFechada: number | null;
  /** Lançamento apagado da venda aberta. */
  removido: { sale_id: number; line_number: number; receivable_code: string | null } | null;
}
const SEM_EFEITO: EfeitoCancelamento = { vendaFechada: null, removido: null };

/**
 * TEF do backend (o agente Aditum é chamado direto pelo navegador). Idempotência por
 * (terminal, NSU) e autorização gravada ANTES de virar pagamento (decisoes.md item 7).
 */
@Injectable()
export class TefService {
  private readonly log = new Logger("Tef");

  constructor(
    private readonly db: DbService,
    private readonly repo: TefRepository,
    private readonly pagamentos: PagamentoRepository,
    private readonly vendaRepo: VendaRepository,
    private readonly vendas: VendaService,
    private readonly totais: TotaisVendaService,
    private readonly impressora: Impressora,
  ) {}

  /** POST /venda/tef/ativar-pinpad — credenciais do agente e corpo do /v2/pinpad/init. */
  ativarPinpad(sessao: SessaoDoOperador, req: TefAtivarPinpadRequisicao): Promise<TefAtivarPinpadResposta> {
    return this.db.transaction(async (tx) => {
      const cfg = await this.repo.configuracao(tx, req.CodigoLoja, req.codigo_terminal);
      if (!cfg) throw new ErroDoPdv(MSG_TEF.configuracao(req.CodigoLoja, req.codigo_terminal), 404);
      if (!cfg.cnpj) throw new ErroDoPdv(MSG_SEM_EMITENTE, 404);
      const op = await this.vendas.operadorDaSessao(tx, sessao);
      const corpo: PinpadBody = {
        applicationName: cfg.application_name,
        applicationVersion: cfg.application_version,
        cnpj: cfg.cnpj, // do emitente ativo de public
        activationCode: cfg.activation_code,
        contactless: cfg.contactless,
        pinpadMessages: {
          approvedMessage: cfg.approved_message ?? "APROVADA",
          declinedMessage: cfg.declined_message ?? "NEGADA",
          initializationMessage: cfg.initialization_message ?? "INICIALIZANDO",
          processingMessage: cfg.processing_message ?? "PROCESSANDO",
        },
      };
      // O token é credencial: não vai para o log nem para o evento.
      await this.repo.inserirEvento(tx, {
        terminalId: cfg.terminal_id,
        transactionId: null,
        nsu: null,
        type: "pinpad_activation",
        success: true,
        payload: { CodigoLoja: req.CodigoLoja, codigo_terminal: req.codigo_terminal },
        operatorId: op.id,
      });
      return {
        success: true,
        statuscode: 200,
        msgerro: "",
        codigo_terminal: cfg.terminal_code,
        CodigoLoja: cfg.store_code,
        modelo_tef: cfg.tef_model ?? "ADITUM",
        titulo_solucao_tef: cfg.solution_title,
        aditum_token: cfg.access_token,
        pinpad_body: JSON.stringify(corpo),
      };
    });
  }

  /**
   * POST /venda/tef/finalizar-transacao — cria o pagamento TEF. Em DUAS transações: (1) grava a
   * autorização (fica gravada mesmo se o pagamento falhar, para conciliação); (2) cria o
   * lançamento e liga à autorização. Repetir com o mesmo NSU devolve o mesmo resultado.
   */
  async finalizarTransacao(sessao: SessaoDoOperador, req: TefFinalizarTransacaoRequisicao): Promise<TefFinalizarTransacaoResposta> {
    const nsu = normalizarNsu(req.tef_nsu);
    if (!nsu) throw new ErroDoPdv(MSG_TEF.nsuInvalido, 400);
    const tipo = mapearTipoTransacao(req.tef_tipo_transacao);
    if (!tipo) throw new ErroDoPdv(MSG_TEF.tipoInvalido(req.tef_tipo_transacao), 400);
    const resposta: TefFinalizarTransacaoResposta = {
      success: true,
      statuscode: 200,
      msgerro: "",
      N_ControleCaixa: req.N_ControleCaixa,
      N_CodigoCupom: req.N_CodigoCupom,
      CodigoLoja: req.CodigoLoja,
      transacao_aprovada: true,
    };

    // (1) autorização
    const registro = await this.db.transaction(async (tx) => {
      const terminal = await this.vendas.terminalDaSessao(tx, sessao);
      const op = await this.vendas.operadorDaSessao(tx, sessao);
      const venda = await this.vendaRepo.vendaPorNumero(tx, req.N_ControleCaixa, req.N_CodigoCupom);
      const daSessao = venda && venda.terminal_code === terminal.code ? venda : null;
      const id = await this.repo.inserirAutorizacao(tx, {
        terminalId: terminal.id,
        storeId: terminal.store_id,
        cashSessionId: daSessao?.cash_session_id ?? null,
        saleId: daSessao?.id ?? null,
        nsu,
        authorization: req.tef_cod_autorizacao.trim() || null,
        brand: req.tef_bandeira.trim() || null,
        acquirerName: adquirenteDoPayload(req.tef_payload),
        type: tipo.tipo,
        installments: req.tef_qtd_parcelas,
        amount: req.valor,
        origin: req.origem_venda,
        payload: req.tef_payload,
        operatorId: op.id,
      });
      const atual = (await this.repo.transacao(tx, terminal.id, nsu))!;
      return { terminal, venda: daSessao, nova: id !== null, atual };
    });
    if (!registro.nova) {
      const { atual, venda } = registro;
      // O valor que vale é o da autorização gravada; reenvio com o mesmo NSU e outro valor é recusado.
      if (paraCentavos(atual.amount) !== paraCentavos(req.valor)) {
        throw new ErroDoPdv(MSG_TEF.valorDivergente(nsu, formatarReais(paraCentavos(atual.amount)), formatarReais(paraCentavos(req.valor))), 409);
      }
      if (atual.sale_payment_id !== null) {
        if (venda && atual.sale_id !== venda.id) throw new ErroDoPdv(MSG_TEF.outraVenda(nsu), 409);
        return resposta; // idempotente: mesmo NSU, mesmo pagamento
      }
      if (atual.status !== "approved") throw new ErroDoPdv(MSG_TEF.jaCancelada(nsu), 409);
    }

    // (2) pagamento
    try {
      await this.db.transaction(async (tx) => {
        const venda = await this.vendas.vendaTravada(tx, sessao, req.N_ControleCaixa, req.N_CodigoCupom);
        const autorizacao = (await this.repo.transacao(tx, registro.terminal.id, nsu, true))!;
        if (autorizacao.sale_payment_id !== null) return; // outra requisição concorrente já ligou
        if (autorizacao.status !== "approved") throw new ErroDoPdv(MSG_TEF.jaCancelada(nsu), 409);
        const valorCentavos = paraCentavos(autorizacao.amount); // nunca o do navegador
        const saldo = paraCentavos(venda.net_total) - (paraCentavos(venda.paid_total) - paraCentavos(venda.change_total));
        const problema = validarNovoPagamento(saldo, valorCentavos, false);
        if (problema) throw new ErroDoPdv(problema, 409);

        const forma = (await this.pagamentos.formaPorCodigo(tx, -2))!;
        const op = await this.vendas.operadorDaSessao(tx, sessao);
        const { hoje } = await this.pagamentos.hoje(tx);
        const parcelas = tipo.parcelas && tipo.parcelas > 1 ? tipo.parcelas : req.tef_qtd_parcelas;
        const lanc = await this.pagamentos.inserirLancamento(tx, {
          saleId: venda.id,
          methodId: forma.rec_id,
          semCodigoAReceber: false,
          amount: paraReais(valorCentavos),
          installments: parcelas,
          termDays: 0,
          hasDownPayment: false,
          keepSameDay: false,
          tPag: tPagDoCartao(tipo.dcp),
          companyBankAccountId: null,
          releaseAuthorizationId: null,
          operatorId: op.id,
        });
        await this.pagamentos.inserirParcelas(
          tx,
          lanc.id,
          [{ numero: 1, entrada: false, valor: paraReais(valorCentavos), prazoDias: 0, vencimento: hoje, documento: null }],
          true,
        );
        const nomeAdq = adquirenteDoPayload(req.tef_payload);
        const adq = (nomeAdq ? await this.pagamentos.adquirentePorNome(tx, nomeAdq) : null) ?? (await this.pagamentos.adquirentePorNome(tx, "ADITUM"));
        await this.pagamentos.inserirCartao(tx, {
          paymentId: lanc.id,
          entryMode: "tef",
          acquirerId: adq?.id ?? null,
          brandId: null,
          planId: null,
          dcp: tipo.dcp,
          brandName: req.tef_bandeira.trim() || null,
          nsu,
          authorization: req.tef_cod_autorizacao.trim() || null,
        });
        await this.repo.vincular(tx, autorizacao.id, { paymentId: lanc.id, saleId: venda.id, cashSessionId: venda.cash_session_id });
        await this.totais.recalcular(tx, venda.id);
      });
    } catch (e) {
      if (e instanceof ErroDoPdv) {
        this.log.warn(`TEF NSU ${nsu} aprovado sem pagamento (terminal ${registro.terminal.code}): ${e.message}`);
        throw new ErroDoPdv(MSG_TEF.conciliacao(e.message, nsu), e.status);
      }
      throw e;
    }
    return resposta;
  }

  /** POST /venda/tef/cancelar-transacao — grava o cancelamento feito no pinpad (idempotente). */
  async cancelarTransacao(sessao: SessaoDoOperador, req: TefCancelarTransacaoRequisicao): Promise<TefCancelarTransacaoResposta> {
    const nsu = normalizarNsu(req.tef_nsu);
    if (!nsu) throw new ErroDoPdv(MSG_TEF.nsuInvalido, 400);
    const tipo = mapearTipoTransacao(req.tef_tipo_transacao);
    if (!tipo) throw new ErroDoPdv(MSG_TEF.tipoInvalido(req.tef_tipo_transacao), 400);
    const cancelou = req.tef_payload.canceled !== false;
    const vendaFechada = await this.db.transaction(async (tx) => {
      const terminal = await this.vendas.terminalDaSessao(tx, sessao);
      const op = await this.vendas.operadorDaSessao(tx, sessao);
      const travada = await this.transacaoTravada(tx, terminal.id, nsu);
      let transacao = travada.transacao;
      let efeito: EfeitoCancelamento = SEM_EFEITO;
      if (transacao && cancelou) {
        if (transacao.status === "approved") await this.repo.marcarStatus(tx, transacao.id, "cancelled", req.tef_payload);
        efeito = await this.tirarPagamentoDaVenda(tx, transacao, travada.venda);
      } else if (!transacao && req.valor > 0) {
        // O legado não gravava a autorização: registra a transação já cancelada, para auditoria.
        const venda = await this.vendaRepo.vendaPorNumero(tx, req.N_ControleCaixa, req.N_CodigoCupom);
        const daSessao = venda && venda.terminal_code === terminal.code ? venda : null;
        const id = await this.repo.inserirAutorizacao(tx, {
          terminalId: terminal.id,
          storeId: terminal.store_id,
          cashSessionId: daSessao?.cash_session_id ?? null,
          saleId: daSessao?.id ?? null,
          nsu,
          authorization: req.tef_cod_autorizacao.trim() || null,
          brand: req.tef_bandeira.trim() || null,
          acquirerName: adquirenteDoPayload(req.tef_payload),
          type: tipo.tipo,
          installments: tipo.parcelas ?? req.tef_qtd_parcelas,
          amount: req.valor,
          origin: req.origem_venda,
          payload: req.tef_payload.charge ?? {},
          operatorId: op.id,
          status: "cancelled",
          cancelPayload: req.tef_payload,
        });
        transacao = id ? await this.repo.transacao(tx, terminal.id, nsu) : null;
      }
      await this.repo.inserirEvento(tx, {
        terminalId: terminal.id,
        transactionId: transacao?.id ?? null,
        nsu,
        type: "cancellation",
        success: cancelou,
        payload: {
          origem: "CHECKOUT",
          N_ControleCaixa: req.N_ControleCaixa,
          N_CodigoCupom: req.N_CodigoCupom,
          tef_payload: req.tef_payload,
          ...marcasDoEfeito(efeito),
        },
        operatorId: op.id,
      });
      return efeito.vendaFechada;
    });
    // Venda fechada: o cancelamento no cartão fica registrado (já commitado, para conciliação), mas
    // a venda não é reaberta e o pagamento continua nela — o operador precisa cancelar a venda/NFC-e.
    if (vendaFechada !== null) {
      this.log.warn(`TEF NSU ${nsu} cancelado no cartão com a venda ${vendaFechada} já finalizada (terminal ${codigoDoTerminal(sessao)}).`);
      throw new ErroDoPdv(MSG_TEF.vendaFechada(nsu, vendaFechada), 409);
    }
    return {
      success: true,
      statuscode: 200,
      msgerro: "",
      N_ControleCaixa: req.N_ControleCaixa,
      N_CodigoCupom: req.N_CodigoCupom,
      CodigoLoja: req.CodigoLoja,
      transacao_aprovada: false,
    };
  }

  /**
   * Lê a transação (terminal, NSU) travando, ANTES, a venda do pagamento ligado — mesma ordem do
   * finalizar (venda → transação), para não haver deadlock entre os dois.
   */
  private async transacaoTravada(
    tx: Sql,
    terminalId: number,
    nsu: string,
  ): Promise<{ transacao: TransacaoTefRow | null; venda: VendaDoPagamentoRow | null }> {
    const previa = await this.repo.transacao(tx, terminalId, nsu);
    const venda = previa?.sale_payment_id ? await this.repo.vendaDoPagamento(tx, previa.sale_payment_id) : null;
    const transacao = previa ? await this.repo.transacao(tx, terminalId, nsu, true) : null;
    if (!transacao?.sale_payment_id) return { transacao, venda: null };
    // Ligada a outro pagamento entre a leitura e a trava (concorrência rara): relê a venda certa.
    if (transacao.sale_payment_id !== previa?.sale_payment_id || !venda) {
      return { transacao, venda: await this.repo.vendaDoPagamento(tx, transacao.sale_payment_id) };
    }
    return { transacao, venda };
  }

  /**
   * Transação TEF cancelada/desfeita deixa de pagar a venda. Venda aberta: apaga o lançamento
   * (parcelas e cartão em cascata; `tef_transactions.sale_payment_id` vira null e `sale_id` fica para
   * auditoria) e recalcula os totais — o mesmo que o `/venda/formapagto/delete` faz — e devolve o
   * lançamento removido, que vai no evento (o delete do front legado, que vem depois, o reconhece).
   * Venda fechada: NÃO reabre nem mexe no pagamento; devolve o número do cupom para sinalizar.
   * Venda cancelada: nada a fazer.
   */
  private async tirarPagamentoDaVenda(
    tx: Sql,
    transacao: TransacaoTefRow,
    venda: VendaDoPagamentoRow | null,
  ): Promise<EfeitoCancelamento> {
    if (transacao.sale_payment_id === null || !venda) return SEM_EFEITO;
    if (venda.status === "closed") return { vendaFechada: venda.number, removido: null };
    if (venda.status !== "open") return SEM_EFEITO;
    await this.pagamentos.excluir(tx, transacao.sale_payment_id);
    await this.totais.recalcular(tx, venda.sale_id);
    return { vendaFechada: null, removido: { sale_id: venda.sale_id, line_number: venda.line_number, receivable_code: venda.receivable_code } };
  }


  /** POST /venda/tef/reimprimir-comprovante — imprime as vias do payload (ou do que foi gravado). */
  reimprimir(sessao: SessaoDoOperador, req: TefReimprimirComprovanteRequisicao): Promise<TefReimprimirComprovanteResposta> {
    const nsu = normalizarNsu(req.tef_nsu);
    if (!nsu) return Promise.reject(new ErroDoPdv(MSG_TEF.nsuInvalido, 400));
    return this.db.transaction(async (tx) => {
      const terminal = await this.vendas.terminalDaSessao(tx, sessao);
      const op = await this.vendas.operadorDaSessao(tx, sessao);
      const gravada = (await this.repo.transacao(tx, terminal.id, nsu)) ?? (await this.repo.transacaoPorNsu(tx, nsu));
      let linhas = linhasDoComprovante(req.tef_payload);
      if (linhas.length === 0 && gravada) linhas = linhasDoComprovante(gravada.payload);
      if (linhas.length === 0) throw new ErroDoPdv(MSG_TEF.semComprovante(nsu), 404);
      await this.impressora.imprimir({ titulo: `COMPROVANTE TEF NSU ${nsu}`, linhas, terminalCode: terminal.code });
      await this.repo.inserirEvento(tx, {
        terminalId: terminal.id,
        transactionId: gravada?.id ?? null,
        nsu,
        type: "reprint",
        success: true,
        payload: { origem: "ADMINISTRATIVO" },
        operatorId: op.id,
      });
      return { success: true, statuscode: 200, msgerro: "", tef_nsu: nsu, reimpressao_ok: true };
    });
  }

  /** POST /tef/eventos (nova na V2) — auditoria do administrativo TEF; atualiza o status da transação. */
  eventos(sessao: SessaoDoOperador, req: TefEventosRequisicao): Promise<TefEventosResposta> {
    const nsu = req.tef_nsu !== undefined && req.tef_nsu.trim() !== "" ? normalizarNsu(req.tef_nsu) : null;
    if (req.tef_nsu !== undefined && req.tef_nsu.trim() !== "" && !nsu) return Promise.reject(new ErroDoPdv(MSG_TEF.nsuInvalido, 400));
    return this.db.transaction(async (tx) => {
      const codigo = req.codigo_terminal ?? codigoDoTerminal(sessao);
      const terminal = await this.vendaRepo.terminalPorCodigo(tx, codigo);
      if (!terminal) throw new ErroDoPdv(MSG_TEF.terminalNaoEncontrado(codigo), 404);
      const op = await this.vendas.operadorDaSessao(tx, sessao);
      const { transacao, venda } = nsu ? await this.transacaoTravada(tx, terminal.id, nsu) : { transacao: null, venda: null };
      let efeito: EfeitoCancelamento = SEM_EFEITO;
      if (transacao) {
        const novo = statusAposEvento(req.tipo_evento, transacao.status, req.sucesso);
        if (novo) await this.repo.marcarStatus(tx, transacao.id, novo, novo === "approved" ? undefined : req.tef_payload);
        // Cancelamento/desfazimento (do checkout ou do administrativo): mesmo caminho do cancelar-transacao.
        // Venda fechada não é reaberta: o evento é gravado marcado e o log avisa, para conciliação.
        if (novo === "cancelled" || novo === "reversed") {
          efeito = await this.tirarPagamentoDaVenda(tx, transacao, venda);
          if (efeito.vendaFechada !== null) {
            this.log.warn(`TEF NSU ${nsu} ${novo} por evento com a venda ${efeito.vendaFechada} já finalizada (terminal ${terminal.code}).`);
          }
        }
      }
      const id = await this.repo.inserirEvento(tx, {
        terminalId: terminal.id,
        transactionId: transacao?.id ?? null,
        nsu,
        type: EVENTO_TEF[req.tipo_evento],
        success: req.sucesso,
        payload: {
          origem: req.origem,
          mensagem: req.mensagem ?? null,
          valor: req.valor ?? null,
          CodigoLoja: req.CodigoLoja ?? null,
          N_ControleCaixa: req.N_ControleCaixa ?? null,
          N_CodigoCupom: req.N_CodigoCupom ?? null,
          tef_payload: req.tef_payload ?? null,
          ...marcasDoEfeito(efeito),
        },
        operatorId: op.id,
      });
      return { success: true, statuscode: 200, msgerro: "", id_evento: String(id) };
    });
  }
}

/**
 * Marcas do evento TEF: `venda_fechada` (cancelado no cartão com a venda já finalizada — conciliar)
 * e `pagamento_removido` (lançamento que o cancelamento tirou da venda; o `/venda/formapagto/delete`
 * do front legado, que vem logo depois, o reconhece e responde sucesso).
 */
function marcasDoEfeito(e: EfeitoCancelamento) {
  return {
    ...(e.vendaFechada !== null ? { venda_fechada: true, cupom_venda_fechada: e.vendaFechada } : {}),
    ...(e.removido ? { pagamento_removido: e.removido } : {}),
  };
}
