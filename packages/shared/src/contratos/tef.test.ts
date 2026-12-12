import { describe, expect, it } from "vitest";
import { aceita, recusa, sem } from "./_teste-util";
import {
  agenteTefAutorizacaoRequisicao,
  agenteTefAutorizacaoResposta,
  agenteTefBuscaPorNsuResposta,
  agenteTefCancelamentoResposta,
  agenteTefConfirmacaoResposta,
  agenteTefDesativacaoResposta,
  agenteTefDesfazimentoResposta,
  agenteTefNsuParams,
  agenteTefPendentesRequisicao,
  agenteTefPendentesResposta,
  agenteTefPinpadInitRequisicao,
  agenteTefPinpadInitResposta,
  agenteTefStatusResposta,
  tefAtivarPinpadErro,
  tefAtivarPinpadRequisicao,
  tefAtivarPinpadResposta,
  tefCancelarTransacaoRequisicao,
  tefCancelarTransacaoResposta,
  tefEventosErro,
  tefEventosRequisicao,
  tefEventosResposta,
  tefFinalizarTransacaoRequisicao,
  tefFinalizarTransacaoResposta,
  tefReimprimirComprovanteErro,
  tefReimprimirComprovanteRequisicao,
  tefReimprimirComprovanteResposta,
} from "./tef";

const pinpadBody = {
  applicationName: "EasyPDV", applicationVersion: "1.0.0", cnpj: "12345678000199", activationCode: "ABC123",
  contactless: true,
  pinpadMessages: { approvedMessage: "APROVADO", declinedMessage: "NEGADO", initializationMessage: "INICIANDO", processingMessage: "PROCESSANDO" },
};
const charge = {
  acquirerName: "STONE", aid: "A0000000031010", amount: 1500, authorizationCode: "123456", authorizationResponseCode: "00",
  brand: "VISA", cardNumber: "************1234", creationDateTime: "2025-01-01T10:00:00", installmentNumber: 1,
  installmentType: "None", isApproved: true, isCanceled: false, isCaptured: true, nsu: "000123456", paymentType: "Debit",
  transactionId: "tx-1", cardholderReceipt: ["VIA CLIENTE"], merchantReceipt: ["VIA LOJA"],
};
const respostaAutorizacao = { success: true, isApproved: true, status: "FINISHED", charge, errors: [] };

describe("POST /venda/tef/ativar-pinpad", () => {
  const resp = {
    success: true, statuscode: 200, msgerro: "", codigo_terminal: 7, CodigoLoja: 1, modelo_tef: "ADITUM",
    titulo_solucao_tef: "Aditum TEF", aditum_token: "tok-123", pinpad_body: JSON.stringify(pinpadBody),
  };
  it("aceita o corpo de capitalização mista e a resposta com pinpad_body em string JSON", () => {
    aceita(tefAtivarPinpadRequisicao, { codigo_terminal: 7, CodigoLoja: 1 });
    aceita(tefAtivarPinpadResposta, resp);
    aceita(tefAtivarPinpadErro, { success: false, statuscode: 404, msgerro: "Terminal sem TEF" });
  });
  it("recusa sem CodigoLoja, pinpad_body que não é JSON e sem aditum_token", () => {
    recusa(tefAtivarPinpadRequisicao, { codigo_terminal: 7 }, "CodigoLoja");
    recusa(tefAtivarPinpadResposta, { ...resp, pinpad_body: "{nao json" }, "pinpad_body");
    recusa(tefAtivarPinpadResposta, sem(resp, "aditum_token"), "aditum_token");
  });
});

describe("POST /venda/tef/finalizar-transacao", () => {
  const req = {
    N_ControleCaixa: 345, N_CodigoCupom: 12, CodigoLoja: 1, origem_venda: "PDV", valor: 15,
    tef_nsu: "000123456", tef_cod_autorizacao: "123456", tef_bandeira: "VISA", tef_tipo_transacao: "DEBITO",
    tef_qtd_parcelas: 1, tef_payload: respostaAutorizacao,
  };
  it("aceita o corpo do CartaoTEFDialog.tsx:361 e a resposta", () => {
    aceita(tefFinalizarTransacaoRequisicao, req);
    aceita(tefFinalizarTransacaoResposta, {
      success: true, statuscode: 200, msgerro: "", N_ControleCaixa: 345, N_CodigoCupom: 12, CodigoLoja: 1, transacao_aprovada: true,
    });
  });
  it("mantém o tef_payload íntegro", () => {
    expect(aceita(tefFinalizarTransacaoRequisicao, req).tef_payload).toEqual(respostaAutorizacao);
  });
  it("recusa sem NSU, tipo fora do vocabulário e payload ausente", () => {
    recusa(tefFinalizarTransacaoRequisicao, { ...req, tef_nsu: "" }, "tef_nsu");
    recusa(tefFinalizarTransacaoRequisicao, { ...req, tef_tipo_transacao: "CREDITO_PARCELADO_LOJA_3X" }, "tef_tipo_transacao");
    recusa(tefFinalizarTransacaoRequisicao, sem(req, "tef_payload"), "tef_payload");
  });
});

describe("POST /venda/tef/cancelar-transacao", () => {
  const req = {
    N_ControleCaixa: 345, N_CodigoCupom: 12, CodigoLoja: 1, origem_venda: "PDV", valor: 45,
    tef_nsu: "123456", tef_cod_autorizacao: "654321", tef_bandeira: "MASTERCARD", tef_tipo_transacao: "CREDITO_PARCELADO_LOJA_3X",
    tef_qtd_parcelas: 3, tef_payload: { canceled: true, charge, errors: [], status: "FINISHED" },
  };
  it("aceita o vocabulário do CancelarTEFDialog.tsx:274", () => {
    aceita(tefCancelarTransacaoRequisicao, req);
    for (const t of ["DEBITO", "CREDITO_AVISTA", "CREDITO_PARCELADO_ADM_6X", "CREDITO_PARCELADO_2X"]) {
      aceita(tefCancelarTransacaoRequisicao, { ...req, tef_tipo_transacao: t });
    }
    aceita(tefCancelarTransacaoResposta, { success: true, statuscode: 200, msgerro: "" });
  });
  it("recusa tipo desconhecido e sem NSU", () => {
    recusa(tefCancelarTransacaoRequisicao, { ...req, tef_tipo_transacao: "ESTORNO" }, "tef_tipo_transacao");
    recusa(tefCancelarTransacaoRequisicao, sem(req, "tef_nsu"), "tef_nsu");
  });
});

describe("POST /venda/tef/reimprimir-comprovante", () => {
  it("aceita o corpo do TEFAdminDialog.tsx:475 e a resposta com reimpressao_ok", () => {
    aceita(tefReimprimirComprovanteRequisicao, { tef_nsu: "123456", tef_payload: charge });
    aceita(tefReimprimirComprovanteResposta, { success: true, statuscode: 200, msgerro: "", tef_nsu: "123456", reimpressao_ok: true });
    aceita(tefReimprimirComprovanteErro, { success: false, msgerro: "Impressora offline", reimpressao_ok: false });
  });
  it("recusa sem payload e resposta sem reimpressao_ok", () => {
    recusa(tefReimprimirComprovanteRequisicao, { tef_nsu: "123456" }, "tef_payload");
    recusa(tefReimprimirComprovanteResposta, { success: true }, "reimpressao_ok");
  });
});

describe("POST /tef/eventos (nova, decisoes.md item 7)", () => {
  it("aceita cancelamento administrativo e desativação sem NSU", () => {
    const saida = aceita(tefEventosRequisicao, {
      tipo_evento: "CANCELAMENTO", sucesso: true, tef_nsu: "000123456", valor: 15, tef_payload: { canceled: true, charge },
    });
    expect(saida.origem).toBe("ADMINISTRATIVO");
    aceita(tefEventosRequisicao, { tipo_evento: "DESATIVACAO", sucesso: true });
    aceita(tefEventosResposta, { success: true, statuscode: 201, msgerro: "", id_evento: "ev-1" });
    aceita(tefEventosErro, { success: false, statuscode: 400, msgerro: "x" });
  });
  it("recusa confirmação sem NSU, tipo desconhecido e sem 'sucesso'", () => {
    recusa(tefEventosRequisicao, { tipo_evento: "CONFIRMACAO", sucesso: true }, "tef_nsu");
    recusa(tefEventosRequisicao, { tipo_evento: "VENDA", sucesso: true }, "tipo_evento");
    recusa(tefEventosRequisicao, { tipo_evento: "DESATIVACAO" }, "sucesso");
  });
});

describe("Agente TEF local (https://localhost:4090/v2)", () => {
  it("GET /status", () => {
    aceita(agenteTefStatusResposta, {
      status: "Initialized", paymentInProgress: false,
      terminalInfo: { contactlessSupported: true, manufacturer: "GERTEC", model: "PPC930", serialNumber: "S1" },
    });
    recusa(agenteTefStatusResposta, { paymentInProgress: false }, "status");
  });
  it("POST /pinpad/init", () => {
    aceita(agenteTefPinpadInitRequisicao, pinpadBody);
    aceita(agenteTefPinpadInitResposta, {
      success: true, availableBrands: ["VISA"], errors: [], terminalInfo: { model: "PPC930" },
      merchantInfo: { fantasyName: "LOJA", acquirers: [] }, traceKey: null,
    });
    aceita(agenteTefPinpadInitResposta, { success: false, errors: ["Código de ativação inválido"] });
    recusa(agenteTefPinpadInitRequisicao, sem(pinpadBody, "activationCode"), "activationCode");
  });
  it("POST /charge/authorization (opções 1–4 da UI)", () => {
    aceita(agenteTefAutorizacaoRequisicao, { amount: 1500, paymentType: "Debit", installmentType: "None", installmentNumber: 1 });
    aceita(agenteTefAutorizacaoRequisicao, { amount: 1500, paymentType: "Credit", installmentType: "Issuer", installmentNumber: 6 });
    aceita(agenteTefAutorizacaoResposta, respostaAutorizacao);
    aceita(agenteTefAutorizacaoResposta, { success: false, errors: [{ errorCode: "TIMEOUT" }] });
    recusa(agenteTefAutorizacaoRequisicao, { amount: 15.5, paymentType: "Debit", installmentType: "None", installmentNumber: 1 }, "amount");
    recusa(agenteTefAutorizacaoRequisicao, { amount: 1500, paymentType: "Pix", installmentType: "None", installmentNumber: 1 }, "paymentType");
  });
  it("GET /charge/confirmation/{nsu}", () => {
    aceita(agenteTefNsuParams, { nsu: "123456" });
    aceita(agenteTefConfirmacaoResposta, { confirmed: true, success: true });
    recusa(agenteTefNsuParams, { nsu: "12a" }, "nsu");
  });
  it("GET /charge/cancelation/by-id/{nsu} e /charge/reversal/by-nsu/{nsu}", () => {
    aceita(agenteTefCancelamentoResposta, { status: "FINISHED", canceled: true, charge: { ...charge, isCanceled: true } });
    aceita(agenteTefDesfazimentoResposta, { canceled: false, errors: [{ code: -1950, description: "TRANSAÇÃO JÁ CANCELADA" }] });
    recusa(agenteTefCancelamentoResposta, { canceled: "sim" }, "canceled");
  });
  it("GET /charge/by-nsu/{nsu9}", () => {
    aceita(agenteTefBuscaPorNsuResposta, charge);
    aceita(agenteTefBuscaPorNsuResposta, { errors: [{ description: "Não encontrada" }], operatorMessage: "NSU inexistente" });
    recusa(agenteTefBuscaPorNsuResposta, { nsu: 123 }, "nsu");
  });
  it("GET /charge/pending", () => {
    expect(aceita(agenteTefPendentesRequisicao, {})).toEqual({ currentPage: 1, pageSize: 5 });
    aceita(agenteTefPendentesResposta, { success: true, charges: [{ ...charge, merchantChargeId: "MC000123456" }], errors: [] });
    recusa(agenteTefPendentesResposta, { success: true }, "charges");
  });
  it("GET /pinpad/deactivation (corpo null)", () => {
    aceita(agenteTefDesativacaoResposta, null);
    recusa(agenteTefDesativacaoResposta, {});
  });
});
