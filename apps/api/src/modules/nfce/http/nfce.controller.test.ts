import {
  MSG_NFCE_EMITIDA,
  nfceCancelarErro,
  nfceCorrigirNcmErro,
  nfceEmitirErro,
  nfceEmitirResposta,
  nfceImprimirErro,
  nfceValidarNcmCadastroErro,
  nfceValidarNcmErro,
  nfceVerificarErro,
} from "@easypdv/shared";
import { describe, expect, it } from "vitest";
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import type { NcmService } from "../application/ncm.service";
import type { NfceService } from "../application/nfce.service";
import { NfceController } from "./nfce.controller";

const sessao = { operatorId: 1, operatorName: "MARIA", terminalId: 301, storeId: 1 };

function controller(nfce: Partial<NfceService> = {}, ncm: Partial<NcmService> = {}) {
  return new NfceController(nfce as NfceService, ncm as NcmService);
}

async function corpoDoErro(p: Promise<unknown>): Promise<{ status: number; corpo: Record<string, unknown> }> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ErroDoPdv) return { status: e.status, corpo: e.corpo };
    throw e;
  }
  throw new Error("era para ter falhado");
}

describe("NfceController — entrada inválida dá 400 no envelope de cada rota", () => {
  it("verificar: família B", async () => {
    const r = await corpoDoErro(controller().verificar({ n_controlecaixa: "x" }));
    expect(r.status).toBe(400);
    expect(nfceVerificarErro.parse(r.corpo).statusCode).toBe(400);
  });

  it("validar-ncm: B com data (o front lê data.tem_pendencias)", async () => {
    const r = await corpoDoErro(controller().validarNcm({ n_controlecaixa: 5 }));
    expect(r.status).toBe(400);
    expect(nfceValidarNcmErro.parse(r.corpo).data).toMatchObject({ n_controlecaixa: 5, tem_pendencias: false, itens: [] });
  });

  it("validar-ncm-cadastro: msg/msgErro/status", async () => {
    const r = await corpoDoErro(controller().validarNcmCadastro({ ncm: "123" }));
    const c = nfceValidarNcmCadastroErro.parse(r.corpo);
    expect(c).toMatchObject({ status: 400, statusCode: 400 });
    expect(c.msg).toMatch(/8 dígitos/);
  });

  it("corrigir-ncm: erro/msgErro", async () => {
    const r = await corpoDoErro(controller().corrigirNcm({ itens: [] }));
    expect(nfceCorrigirNcmErro.parse(r.corpo).erro).toMatch(/Nenhum item/);
  });

  it("emitir e imprimir: msgErro/erro", async () => {
    const e = await corpoDoErro(controller().emitir({ n_controlecaixa: 1 }, sessao));
    expect(nfceEmitirErro.parse(e.corpo)).toMatchObject({ statusCode: 400, erro: expect.any(String) });
    const i = await corpoDoErro(controller().imprimir({ n_controlecaixa: 1, n_codigocupom: 1, codigo_loja: 1, codigo_terminal: 1, tipo_impressao: "colorida" }));
    expect(nfceImprimirErro.parse(i.corpo).statusCode).toBe(400);
  });

  it("cancelar: msgErro/error (error, não erro)", async () => {
    const r = await corpoDoErro(controller().cancelar({ n_controlecaixa: 1, n_codigocupom: 1, codigo_loja: 1, codigo_terminal: 1, justificativa: "curta" }, sessao));
    const c = nfceCancelarErro.parse(r.corpo);
    expect(c.error).toMatch(/15/);
    expect(r.corpo).not.toHaveProperty("erro");
  });
});

describe("NfceController — erros do serviço e sucesso", () => {
  it("reembala o erro de negócio (até de outro módulo, família C) no envelope da rota", async () => {
    const nfce = {
      emitir: async () => {
        throw new ErroDoPdv("Pagamentos não cobrem o total da venda.", 409, { success: false, statuscode: 409, msgerro: "x" });
      },
      cancelar: async () => {
        throw new ErroDoPdv("Prazo de cancelamento expirado.", 409);
      },
    };
    const corpoEmitir = { n_controlecaixa: 1, n_codigocupom: 1, cod_terminal: 7, codigo_loja: 1 };
    const e = await corpoDoErro(controller(nfce).emitir(corpoEmitir, sessao));
    expect(e).toEqual({ status: 409, corpo: { success: false, statusCode: 409, msgErro: "Pagamentos não cobrem o total da venda.", erro: "Pagamentos não cobrem o total da venda." } });
    const c = await corpoDoErro(controller(nfce).cancelar({ n_controlecaixa: 1, n_codigocupom: 1, codigo_loja: 1, codigo_terminal: 7, justificativa: "Cliente desistiu da compra" }, sessao));
    expect(c.corpo).toEqual({ success: false, statusCode: 409, msgErro: "Prazo de cancelamento expirado.", error: "Prazo de cancelamento expirado." });
  });

  it("passa ao serviço a requisição já normalizada (\"sem\" → \"nenhuma\", strings → números)", async () => {
    let recebido: unknown;
    const nfce = {
      emitir: async (req: unknown) => {
        recebido = req;
        return { success: true as const, statusCode: 200, msgErro: "", data: { n_controlecaixa: 1, n_codigocupom: 2, msg: MSG_NFCE_EMITIDA, tipo_impressao: "nenhuma", numero_nfe: "1", icms_total_nota: "0,00" } };
      },
    };
    const r = await controller(nfce).emitir({ n_controlecaixa: "1", n_codigocupom: "2", cod_terminal: "7", codigo_loja: 1, tipo_impressao: "sem" }, sessao);
    expect(nfceEmitirResposta.parse(r)).toBeTruthy();
    expect(recebido).toMatchObject({ n_controlecaixa: 1, n_codigocupom: 2, cod_terminal: 7, tipo_impressao: "nenhuma", fp_cupom_especial: 0 });
  });
});
