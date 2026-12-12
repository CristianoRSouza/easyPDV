import { describe, expect, it } from "vitest";
import { aceita, recusa, sem } from "./_teste-util";
import {
  balancaPesoErro,
  balancaPesoResposta,
  impressaoCupomRequisicao,
  impressaoCupomResposta,
  statusResposta,
} from "./hardware";

describe("GET /status", () => {
  it("aceita { status: 'online' } (EasyPDVBackEnd.dpr:189)", () => {
    aceita(statusResposta, { status: "online" });
  });
  it("recusa corpo sem status", () => {
    recusa(statusResposta, {}, "status");
  });
});

describe("GET /balanca/peso", () => {
  it("aceita o sucesso do BalancaController.pas", () => {
    aceita(balancaPesoResposta, { success: true, peso: 1.234, unidade: "kg" });
  });
  it("aceita o erro { success:false, erro }", () => {
    aceita(balancaPesoErro, { success: false, erro: "Balança não responde" });
  });
  it("recusa sucesso sem peso", () => {
    recusa(balancaPesoResposta, { success: true, unidade: "kg" }, "peso");
  });
});

describe("POST /impressao/cupom", () => {
  const req = {
    comanda: "15",
    produtos: [{ descricao: "X-BURGUER", quantidade: 2, valorUnitario: 10, valorTotal: 20 }],
    total: 20,
  };
  it("aceita o corpo declarado em delphiApi.ts:451", () => {
    aceita(impressaoCupomRequisicao, req);
    aceita(impressaoCupomResposta, { success: true });
  });
  it("aceita comanda numérica e valores como string", () => {
    const saida = aceita(impressaoCupomRequisicao, { ...req, comanda: 15, total: "20,00" });
    expect(saida.comanda).toBe("15");
    expect(saida.total).toBe(20);
  });
  it("recusa sem produtos", () => {
    recusa(impressaoCupomRequisicao, sem(req, "produtos"), "produtos");
  });
});
