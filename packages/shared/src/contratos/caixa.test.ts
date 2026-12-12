import { describe, expect, it } from "vitest";
import { aceita, recusa } from "./_teste-util";
import {
  caixaAberturaDadosResposta,
  caixaAbrirErro,
  caixaAbrirRequisicao,
  caixaAbrirResposta,
  caixaStatusErro,
  caixaStatusResposta,
} from "./caixa";

describe("GET /caixa/status", () => {
  it("aceita aberto e fechado (CaixaController.pas)", () => {
    aceita(caixaStatusResposta, { success: true, aberto: true, n_controlecaixa: 345 });
    aceita(caixaStatusResposta, { success: true, aberto: false });
  });
  it("aceita o erro 404 com aberto:false", () => {
    aceita(caixaStatusErro, { success: false, erro: "Terminal não encontrado: CAIXA1", aberto: false });
  });
  it("recusa aberto sem n_controlecaixa", () => {
    recusa(caixaStatusResposta, { success: true, aberto: true });
  });
});

describe("GET /caixa/abertura", () => {
  it("aceita a resposta tipada em delphiApi.ts:704", () => {
    aceita(caixaAberturaDadosResposta, {
      success: true,
      terminal: { codigo: 7, nome: "CAIXA 1" },
      dataHoraServidor: "2025-01-01 08:00:00",
      proximoControleCaixa: 346,
      saldoAnterior: 150.5,
    });
  });
  it("recusa sem terminal", () => {
    recusa(caixaAberturaDadosResposta, {
      success: true, dataHoraServidor: "x", proximoControleCaixa: 1, saldoAnterior: 0,
    }, "terminal");
  });
});

describe("POST /caixa/abertura", () => {
  it("aceita o corpo do AbrirCaixaDialog.tsx:110 e a resposta", () => {
    aceita(caixaAbrirRequisicao, { codigoOperador: 12, suprimentoInicial: 100.5 });
    aceita(caixaAbrirResposta, {
      success: true,
      caixa: { n_controlecaixa: 346, terminal: { codigo: 7, nome: "CAIXA 1" }, dataAbertura: "2025-01-01", horaAbertura: "08:00" },
    });
    aceita(caixaAbrirErro, { success: false, erro: "Já existe caixa aberto hoje" });
  });
  it("aceita suprimento como string com vírgula", () => {
    expect(aceita(caixaAbrirRequisicao, { codigoOperador: "12", suprimentoInicial: "100,50" }).suprimentoInicial).toBe(100.5);
  });
  it("recusa sem codigoOperador, suprimento negativo ou acima do teto", () => {
    recusa(caixaAbrirRequisicao, { suprimentoInicial: 0 }, "codigoOperador");
    recusa(caixaAbrirRequisicao, { codigoOperador: 1, suprimentoInicial: -1 }, "suprimentoInicial");
    recusa(caixaAbrirRequisicao, { codigoOperador: 1, suprimentoInicial: 1_000_000 }, "suprimentoInicial");
  });
});
