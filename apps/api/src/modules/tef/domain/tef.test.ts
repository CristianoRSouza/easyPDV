import { describe, expect, it } from "vitest";
import { adquirenteDoPayload, linhasDoComprovante, mapearTipoTransacao, normalizarNsu, statusAposEvento } from "./tef";

describe("normalizarNsu", () => {
  it("tira zeros à esquerda e recusa não-dígitos", () => {
    expect(normalizarNsu("000123456")).toBe("123456");
    expect(normalizarNsu(" 123 ")).toBe("123");
    expect(normalizarNsu("000")).toBe("0");
    expect(normalizarNsu("12a")).toBeNull();
    expect(normalizarNsu("")).toBeNull();
    expect(normalizarNsu(undefined)).toBeNull();
  });
});

describe("mapearTipoTransacao", () => {
  it("vocabulário do finalizar", () => {
    expect(mapearTipoTransacao("DEBITO")).toEqual({ tipo: "debit", dcp: 1, parcelas: 1 });
    expect(mapearTipoTransacao("CREDITO_AVISTA")).toEqual({ tipo: "credit", dcp: 2, parcelas: 1 });
    expect(mapearTipoTransacao("CREDITO_PARCELADO_LOJA")).toEqual({ tipo: "credit_installment_merchant", dcp: 3, parcelas: null });
    expect(mapearTipoTransacao("CREDITO_PARCELADO_ADM")).toEqual({ tipo: "credit_installment_issuer", dcp: 4, parcelas: null });
  });
  it("vocabulário do cancelar, com parcelas", () => {
    expect(mapearTipoTransacao("CREDITO_PARCELADO_LOJA_3X")).toEqual({ tipo: "credit_installment_merchant", dcp: 3, parcelas: 3 });
    expect(mapearTipoTransacao("CREDITO_PARCELADO_ADM_10X")).toEqual({ tipo: "credit_installment_issuer", dcp: 4, parcelas: 10 });
    expect(mapearTipoTransacao("credito_parcelado_2x")).toEqual({ tipo: "credit_installment_merchant", dcp: 3, parcelas: 2 });
    expect(mapearTipoTransacao("PIX")).toBeNull();
  });
});

describe("statusAposEvento", () => {
  it("cancela, desfaz e confirma só quando faz sentido", () => {
    expect(statusAposEvento("CANCELAMENTO", "approved", true)).toBe("cancelled");
    expect(statusAposEvento("DESFAZIMENTO", "pending", true)).toBe("reversed");
    expect(statusAposEvento("CONFIRMACAO", "pending", true)).toBe("approved");
    expect(statusAposEvento("CONFIRMACAO", "approved", true)).toBeNull();
    expect(statusAposEvento("CANCELAMENTO", "cancelled", true)).toBeNull();
    expect(statusAposEvento("CANCELAMENTO", "approved", false)).toBeNull();
    expect(statusAposEvento("REIMPRESSAO", "approved", true)).toBeNull();
  });
});

describe("comprovante", () => {
  it("junta as duas vias, no objeto ou em charge", () => {
    expect(linhasDoComprovante({ merchantReceipt: ["LOJA 1"], cardholderReceipt: ["CLIENTE 1"] })).toEqual([
      "--- VIA ESTABELECIMENTO ---",
      "LOJA 1",
      "",
      "--- VIA CLIENTE ---",
      "CLIENTE 1",
    ]);
    expect(linhasDoComprovante({ charge: { cardholderReceipt: "A\nB" } })).toEqual(["--- VIA CLIENTE ---", "A", "B"]);
    expect(linhasDoComprovante({ charge: null })).toEqual([]);
    expect(linhasDoComprovante(null)).toEqual([]);
  });
  it("lê o adquirente", () => {
    expect(adquirenteDoPayload({ charge: { acquirerName: "STONE" } })).toBe("STONE");
    expect(adquirenteDoPayload({ acquirerName: " " })).toBeNull();
    expect(adquirenteDoPayload("x")).toBeNull();
  });
});
