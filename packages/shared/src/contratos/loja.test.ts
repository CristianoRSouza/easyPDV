import { describe, it } from "vitest";
import { aceita, recusa } from "./_teste-util";
import { lojaPdvErro, lojaPdvResposta } from "./loja";

describe("GET /loja/pdv", () => {
  it("aceita só os campos do LojaController.pas:58", () => {
    aceita(lojaPdvResposta, { success: true, loja: { codigoLoja: 1, razaoSocial: "LOJA LTDA", cnpj: "12345678000199" } });
  });
  it("aceita os campos extras lidos pelo Delivery e pela NFC-e (decisoes.md item 9)", () => {
    aceita(lojaPdvResposta, {
      success: true,
      loja: {
        codigoLoja: 1, razaoSocial: "LOJA LTDA", cnpj: "12345678000199",
        codigocidade: "3550308", cidade: "SAO PAULO", estado: "SP", cep: "01001000",
      },
    });
  });
  it("aceita o erro 404", () => {
    aceita(lojaPdvErro, { success: false, erro: "Nenhuma loja local encontrada (str_lojalocal = 'S')" });
  });
  it("recusa sem loja e com codigoLoja string", () => {
    recusa(lojaPdvResposta, { success: true }, "loja");
    recusa(lojaPdvResposta, { success: true, loja: { codigoLoja: "1", razaoSocial: "X", cnpj: "1" } }, "loja.codigoLoja");
  });
});
