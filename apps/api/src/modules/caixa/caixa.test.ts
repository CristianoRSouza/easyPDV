import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { caixaAberturaDadosResposta, caixaAbrirErro, caixaAbrirResposta, caixaStatusErro, caixaStatusResposta } from "@easypdv/shared";
import { ErroDoPdv } from "../../common/erro-do-pdv";
import { dbDeTeste, sessaoDeTeste } from "../../test/db-de-teste";
import { OperadorRepositorio } from "../auth/infrastructure/operador.repositorio";
import { garantirTerminal, limparTerminal } from "../loja/dados-de-teste";
import { TerminalRepositorio } from "../loja/infrastructure/terminal.repositorio";
import { CaixaService } from "./application/caixa.service";
import { reaisParaCentavos, situacaoDoCaixa } from "./domain/caixa";
import { CaixaController } from "./http/caixa.controller";
import { CaixaRepositorio } from "./infrastructure/caixa.repositorio";

describe("caixa — domínio", () => {
  it("só o caixa de HOJE conta como aberto; o de ontem é esquecido", () => {
    expect(situacaoDoCaixa(null, "2026-12-10")).toBe("nenhum");
    expect(situacaoDoCaixa({ business_date: "2026-12-10" }, "2026-12-10")).toBe("aberto-hoje");
    expect(situacaoDoCaixa({ business_date: "2026-12-09" }, "2026-12-10")).toBe("esquecido");
  });

  it("reaisParaCentavos arredonda para o centavo", () => {
    expect(reaisParaCentavos(0.1 + 0.2)).toBe(30);
    expect(reaisParaCentavos(999_999.99)).toBe(99_999_999);
  });
});

describe("caixa — serviço e controller (banco de teste, terminal 110)", () => {
  const db = dbDeTeste();
  const repo = new CaixaRepositorio(db);
  const servico = new CaixaService(db, repo, new TerminalRepositorio(db), new OperadorRepositorio(db));
  const controller = new CaixaController(servico);
  const sessao = sessaoDeTeste(110, 1);

  beforeEach(async () => {
    await garantirTerminal(db, 110);
    await limparTerminal(db, 110);
  });
  afterAll(async () => {
    await limparTerminal(db, 110);
    await db.onModuleDestroy();
  });

  const falha = async (p: Promise<unknown>) => {
    try {
      await p;
    } catch (e) {
      return e as ErroDoPdv;
    }
    throw new Error("esperava erro");
  };

  it("status fechado → abre → status aberto com o n_controlecaixa", async () => {
    expect(caixaStatusResposta.parse(await controller.status(sessao))).toEqual({ success: true, aberto: false });

    const dados = caixaAberturaDadosResposta.parse(await controller.dadosAbertura(sessao));
    expect(dados.terminal).toEqual({ codigo: 110, nome: "TESTE API1 110" });
    expect(dados.dataHoraServidor).toMatch(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}$/);

    const aberto = caixaAbrirResposta.parse(await controller.abrir(sessao, { codigoOperador: 1, suprimentoInicial: "150,50" }));
    expect(aberto.caixa.terminal.codigo).toBe(110);
    expect(aberto.caixa.dataAbertura).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(aberto.caixa.n_controlecaixa).toBeGreaterThanOrEqual(dados.proximoControleCaixa);

    expect(caixaStatusResposta.parse(await controller.status(sessao))).toEqual({
      success: true,
      aberto: true,
      n_controlecaixa: aberto.caixa.n_controlecaixa,
    });
    const mov = await db.one<{ kind: string; amount: number }>(
      `select kind, amount from pdv.cash_movements where cash_session_id = $1`,
      [aberto.caixa.n_controlecaixa],
    );
    expect(mov).toEqual({ kind: "opening_float", amount: 150.5 });
  });

  it("segundo caixa no mesmo dia = 409 (família A)", async () => {
    await servico.abrir(sessao, { codigoOperador: 1, suprimentoInicial: 0 });
    const e = await falha(servico.abrir(sessao, { codigoOperador: 1, suprimentoInicial: 0 }));
    expect(e.status).toBe(409);
    expect(caixaAbrirErro.parse(e.corpo).erro).toContain("Já existe caixa aberto hoje");
  });

  it("caixa esquecido de ontem: status fechado e a abertura o encerra como expired", async () => {
    const velho = await servico.abrir(sessao, { codigoOperador: 1, suprimentoInicial: 10 });
    await db.query(`update pdv.cash_sessions set business_date = business_date - 1 where id = $1`, [velho.caixa.n_controlecaixa]);
    expect(await servico.status(sessao)).toEqual({ success: true, aberto: false });

    const novo = await servico.abrir(sessao, { codigoOperador: 1, suprimentoInicial: 20 });
    const antigo = await db.one<{ status: string; fechado: boolean }>(
      `select status, closed_at is not null as fechado from pdv.cash_sessions where id = $1`,
      [velho.caixa.n_controlecaixa],
    );
    expect(antigo).toEqual({ status: "expired", fechado: true });
    expect((await servico.status(sessao)) as unknown).toEqual({ success: true, aberto: true, n_controlecaixa: novo.caixa.n_controlecaixa });
  });

  it("saldoAnterior = closing_amount do último caixa fechado do terminal", async () => {
    const c = await servico.abrir(sessao, { codigoOperador: 1, suprimentoInicial: 0 });
    await db.query(`update pdv.cash_sessions set status = 'closed', closed_at = now(), closing_amount = 321.45 where id = $1`, [
      c.caixa.n_controlecaixa,
    ]);
    expect((await servico.dadosAbertura(sessao)).saldoAnterior).toBe(321.45);
  });

  it("terminal inexistente: status 404 com aberto:false; operador diferente do token: 403", async () => {
    const e = await falha(controller.status(sessaoDeTeste(199998, 1)));
    expect(e.status).toBe(404);
    expect(caixaStatusErro.parse(e.corpo)).toEqual({ success: false, erro: "Terminal não encontrado: 199998", aberto: false });
    expect((await falha(servico.abrir(sessao, { codigoOperador: 2, suprimentoInicial: 0 }))).status).toBe(403);
  });

  it("suprimento fora da faixa = 400 no envelope A", async () => {
    const e = await falha(controller.abrir(sessao, { codigoOperador: 1, suprimentoInicial: 1_000_000 }));
    expect(e.status).toBe(400);
    expect(caixaAbrirErro.parse(e.corpo).success).toBe(false);
  });
});
