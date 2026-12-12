import { impressaoCupomErro, impressaoCupomResposta } from "@easypdv/shared";
import { describe, expect, it } from "vitest";
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import { ImpressaoService } from "../application/impressao.service";
import { ImpressaoController } from "./impressao.controller";

const sessao = { operatorId: 1, operatorName: "MARIA", terminalId: 304, storeId: 1 };

function montar() {
  const impressos: Array<{ titulo: string; linhas: string[]; terminalCode: number }> = [];
  const service = new ImpressaoService({ imprimir: async (p) => void impressos.push(p) }, () => new Date("2026-12-10T15:00:00Z"));
  return { controller: new ImpressaoController(service), impressos };
}

describe("POST /impressao/cupom", () => {
  it("imprime a comanda no terminal da sessão e responde { success: true }", async () => {
    const { controller, impressos } = montar();
    const r = await controller.cupom(
      { comanda: 10, produtos: [{ descricao: "X-BURGUER", quantidade: "2", valorUnitario: "14,95", valorTotal: 29.9 }], total: 29.9 },
      sessao,
    );
    expect(impressaoCupomResposta.parse(r)).toEqual({ success: true });
    expect(impressos).toHaveLength(1);
    expect(impressos[0]).toMatchObject({ titulo: "comanda 10", terminalCode: 304 });
    const texto = impressos[0].linhas.join("\n");
    expect(texto).toContain("COMANDA 10");
    expect(texto).toContain("NAO E DOCUMENTO FISCAL");
    expect(texto).toContain("10/12/2026");
    expect(texto).toMatch(/2 x 14,95\s+29,90/);
    expect(texto).toMatch(/TOTAL R\$\s+29,90/);
  });

  it("entrada inválida: 400 { success:false, erro }", async () => {
    const { controller } = montar();
    try {
      await controller.cupom({ comanda: "1", produtos: [], total: 0 }, sessao);
      throw new Error("era para ter falhado");
    } catch (e) {
      expect(e).toBeInstanceOf(ErroDoPdv);
      expect((e as ErroDoPdv).status).toBe(400);
      expect(impressaoCupomErro.parse((e as ErroDoPdv).corpo)).toMatchObject({ success: false });
      expect((e as ErroDoPdv).corpo).not.toHaveProperty("statusCode");
    }
  });

  it("falha da impressora: 500 { success:false, erro }", async () => {
    const service = new ImpressaoService({ imprimir: async () => Promise.reject(new Error("sem papel")) });
    try {
      await new ImpressaoController(service).cupom({ comanda: "1", produtos: [{ descricao: "A", quantidade: 1, valorUnitario: 1, valorTotal: 1 }], total: 1 }, sessao);
      throw new Error("era para ter falhado");
    } catch (e) {
      expect((e as ErroDoPdv).status).toBe(500);
      expect((e as ErroDoPdv).corpo).toEqual({ success: false, erro: "Erro ao imprimir o cupom." });
    }
  });
});
