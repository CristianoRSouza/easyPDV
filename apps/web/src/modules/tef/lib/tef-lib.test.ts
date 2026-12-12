import { ehErroJaCancelada, mensagemDosErros, traduzirMensagemTEF } from "./mensagens";
import { mesmoNsu, nsuDaTransacao, nsuNoveDigitos, somenteDigitosNsu } from "./nsu";
import { montarAutorizacao, tipoTransacaoCancelamento, tipoTransacaoFinalizar } from "./opcoes";
import { digitarCentavos, reaisParaCentavos } from "./valor";
import { comRetentativa } from "./retentativa";
import { ApiError } from "@/shared/http/api-error";
import { listarRegistrosPendentes, registrosPendentesDaVenda, removerRegistroPendente, salvarRegistroPendente, type RegistroTefPendente } from "./registro-pendente";

describe("mensagens do agente", () => {
  it("traduz status de pagamento e de cancelamento; desconhecido volta igual", () => {
    expect(traduzirMensagemTEF("GETTING_PIN")).toBe("Digite a senha no pinpad...");
    expect(traduzirMensagemTEF("STARTING_TRANSACTION")).toBe("Iniciando transação...");
    expect(traduzirMensagemTEF("STARTING_TRANSACTION", true)).toBe("Iniciando cancelamento...");
    expect(traduzirMensagemTEF("FINISHED", true)).toBe("Cancelamento finalizado!");
    expect(traduzirMensagemTEF("XYZ")).toBe("XYZ");
  });

  it("monta a mensagem dos erros (description > message > código) e reconhece 'já cancelada'", () => {
    expect(mensagemDosErros([{ description: "Cartão vencido" }, { message: "Saldo" }, "texto"], "padrão")).toBe("Cartão vencido, Saldo, texto");
    expect(mensagemDosErros([], "padrão")).toBe("padrão");
    expect(mensagemDosErros([{ errorCode: "51" }], "p")).toBe("Erro 51");
    expect(ehErroJaCancelada([{ code: -1950 }])).toBe(true);
    expect(ehErroJaCancelada([{ code: "-1950" }])).toBe(true);
    expect(ehErroJaCancelada([{ description: "TRANSAÇÃO JÁ CANCELADA" }])).toBe(true);
    expect(ehErroJaCancelada([{ code: 10 }])).toBe(false);
  });
});

describe("normalização do NSU", () => {
  it("limpa não-dígitos, aplica 9 dígitos e cai no merchantChargeId", () => {
    expect(somenteDigitosNsu(" 12.345 ")).toBe("12345");
    expect(nsuNoveDigitos("12345")).toBe("000012345");
    expect(nsuNoveDigitos("")).toBe("");
    expect(nsuDaTransacao({ nsu: "777" })).toBe("777");
    expect(nsuDaTransacao({ merchantChargeId: "abc-0000123456789" })).toBe("123456789");
    expect(mesmoNsu("000123", "123")).toBe(true);
    expect(mesmoNsu("", "")).toBe(false);
  });
});

describe("opções de pagamento", () => {
  it("mapeia as opções 1–4 para o corpo do /charge/authorization", () => {
    expect(montarAutorizacao(1000, "1", 5)).toEqual({ amount: 1000, paymentType: "Debit", installmentType: "None", installmentNumber: 1 });
    expect(montarAutorizacao(1000, "2", 5)).toEqual({ amount: 1000, paymentType: "Credit", installmentType: "None", installmentNumber: 1 });
    expect(montarAutorizacao(1000, "3", 3)).toEqual({ amount: 1000, paymentType: "Credit", installmentType: "Merchant", installmentNumber: 3 });
    expect(montarAutorizacao(1000, "4", 2)).toEqual({ amount: 1000, paymentType: "Credit", installmentType: "Issuer", installmentNumber: 2 });
  });

  it("vocabulário do finalizar e do cancelar", () => {
    expect(tipoTransacaoFinalizar("3", 1)).toBe("CREDITO_AVISTA");
    expect(tipoTransacaoFinalizar("3", 3)).toBe("CREDITO_PARCELADO_LOJA");
    expect(tipoTransacaoFinalizar("4", 2)).toBe("CREDITO_PARCELADO_ADM");
    expect(tipoTransacaoCancelamento("DÉBITO", 1)).toBe("DEBITO");
    expect(tipoTransacaoCancelamento("PARCELADO LOJA", 3)).toBe("CREDITO_PARCELADO_LOJA_3X");
    expect(tipoTransacaoCancelamento("PARCELADO ADM", 4)).toBe("CREDITO_PARCELADO_ADM_4X");
    expect(tipoTransacaoCancelamento("PARCELADO", 2)).toBe("CREDITO_PARCELADO_2X");
    expect(tipoTransacaoCancelamento(undefined, 1)).toBe("CREDITO_AVISTA");
  });

  it("valor em centavos", () => {
    expect(reaisParaCentavos(12.3)).toBe(1230);
    expect(reaisParaCentavos(0.1 + 0.2)).toBe(30);
    expect(digitarCentavos(1230, "5", true)).toBe(5);
    expect(digitarCentavos(12, "00", false)).toBe(1200);
    expect(digitarCentavos(99_999_999, "1", false)).toBe(99_999_999);
  });
});

describe("comRetentativa", () => {
  it("repete até dar certo e para no 401", async () => {
    const fn = vi.fn().mockRejectedValueOnce(new Error("rede")).mockResolvedValueOnce({ ok: false, mensagem: "x" }).mockResolvedValueOnce({ ok: true, dados: 1 });
    expect(await comRetentativa(fn, { esperasMs: [0] })).toEqual({ ok: true, dados: 1 });
    expect(fn).toHaveBeenCalledTimes(3);

    const f401 = vi.fn().mockRejectedValue(new ApiError(401, "sessao_expirada", "Sessão expirada"));
    expect(await comRetentativa(f401, { esperasMs: [0] })).toEqual({ ok: false, mensagem: "Sessão expirada" });
    expect(f401).toHaveBeenCalledTimes(1);
  });
});

describe("registro pendente (localStorage)", () => {
  beforeEach(() => localStorage.clear());
  const reg = (nsu: string, cupom = 10): RegistroTefPendente => ({
    versao: 1,
    criadoEm: "2026-12-10T10:00:00Z",
    nsu,
    confirmadoNoAgente: true,
    requisicao: { N_ControleCaixa: 5, N_CodigoCupom: cupom, CodigoLoja: 1, valor: 10, tef_nsu: nsu, tef_tipo_transacao: "DEBITO", tef_payload: {} },
  });

  it("salva por NSU (sem duplicar), filtra pela venda e remove", () => {
    salvarRegistroPendente(reg("123"));
    salvarRegistroPendente(reg("000123"));
    salvarRegistroPendente(reg("999", 11));
    expect(listarRegistrosPendentes()).toHaveLength(2);
    expect(registrosPendentesDaVenda(5, 10).map((r) => r.nsu)).toEqual(["000123"]);
    removerRegistroPendente("123");
    expect(listarRegistrosPendentes().map((r) => r.nsu)).toEqual(["999"]);
  });
});
