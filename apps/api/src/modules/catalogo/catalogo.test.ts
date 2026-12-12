import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  adquirentesCartaoResposta,
  bancosResposta,
  cbsUfResposta,
  cidadeErro,
  cidadeResposta,
  comandasPdvResposta,
  contasBancariasResposta,
  formasPagamentoPdvResposta,
  motoboyListaResposta,
  nfceFormasPagamentoResposta,
  operadorasCartaoResposta,
  planosCartaoResposta,
  preferenciasFormaPagtoErro,
  preferenciasFormaPagtoResposta,
  preferenciasRestaurarPadraoResposta,
  produtosPdvResposta,
} from "@easypdv/shared";
import { ErroDoPdv } from "../../common/erro-do-pdv";
import { dbDeTeste, sessaoDeTeste } from "../../test/db-de-teste";
import { OperadorRepositorio } from "../auth/infrastructure/operador.repositorio";
import { garantirTerminal, limparTerminal } from "../loja/dados-de-teste";
import { TerminalRepositorio } from "../loja/infrastructure/terminal.repositorio";
import { CatalogoService } from "./application/catalogo.service";
import { descricaoContaEmpresa, descricaoDcp, minutosDesde, normalizarCodigoForma } from "./domain/catalogo";
import { CatalogoController } from "./http/catalogo.controller";
import { corpoDeErro } from "./http/familia";
import { CatalogoRepositorio } from "./infrastructure/catalogo.repositorio";

describe("catálogo — domínio", () => {
  it("601/602 viram -1/-2; o resto passa", () => {
    expect(normalizarCodigoForma(601)).toBe(-1);
    expect(normalizarCodigoForma(602)).toBe(-2);
    expect(normalizarCodigoForma(-2)).toBe(-2);
    expect(normalizarCodigoForma(104)).toBe(104);
  });

  it("descrições e minutos", () => {
    expect(descricaoDcp(1)).toBe("DEBITO");
    expect(descricaoDcp(4)).toBe("PARCELADO ADM");
    expect(minutosDesde(new Date("2026-01-01T10:00:00Z"), new Date("2026-01-01T10:59:59Z"))).toBe(59);
    expect(minutosDesde(new Date("2026-01-01T11:00:00Z"), new Date("2026-01-01T10:00:00Z"))).toBe(0);
    expect(
      descricaoContaEmpresa({ description: "CONTA X", bank_code: "001", bank_name: "BANCO DO BRASIL", branch: "1234", account: "999", account_check_digit: "7" }),
    ).toBe("CONTA X - 001 BANCO DO BRASIL AG 1234 CC 999-7");
  });

  it("corpoDeErro por família", () => {
    expect(corpoDeErro("A", "x", 404)).toEqual({ success: false, erro: "x" });
    expect(corpoDeErro("B", "x", 404)).toEqual({ success: false, statusCode: 404, msgErro: "x" });
    expect(corpoDeErro("C", "x", 404)).toEqual({ success: false, statuscode: 404, msgerro: "x" });
  });
});

describe("catálogo — serviço e controller (banco de teste)", () => {
  const db = dbDeTeste();
  const servico = new CatalogoService(new CatalogoRepositorio(db), new TerminalRepositorio(db), new OperadorRepositorio(db));
  const controller = new CatalogoController(servico);
  const sessao7 = sessaoDeTeste(7, 1);
  const sessao130 = sessaoDeTeste(130, 1);

  beforeEach(async () => {
    await garantirTerminal(db, 130);
    await limparTerminal(db, 130);
  });
  afterAll(async () => {
    await limparTerminal(db, 130);
    await db.onModuleDestroy();
  });

  it("produtos do PDV vêm de public: só ativos e não escondidos, ordem por descrição", async () => {
    const r = produtosPdvResposta.parse(await controller.produtos());
    const codigos = r.map((p) => p.codigoProduto);
    expect(codigos).not.toContain(7002); // escondido (pdv.product_pos_settings)
    expect(codigos).not.toContain(7003); // inativo
    expect(codigos).not.toContain(123); // inativo
    expect(codigos).not.toContain(124); // inativo
    expect(codigos).toContain(1001);
    expect(codigos).toContain(121); // sem product_fiscal continua à venda
    expect(new Set(codigos).size).toBe(codigos.length);
    // Ordem do banco; no subconjunto em maiúsculas sem acento ela coincide com a de código.
    const maiusculas = r.filter((p) => p.codigoProduto >= 1001 && p.codigoProduto <= 7003).map((p) => p.descricao);
    expect([...maiusculas].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))).toEqual(maiusculas);
    expect(r.find((p) => p.codigoProduto === 3004)?.unidade).toBe("KG");
    expect(r.find((p) => p.codigoProduto === 113)).toMatchObject({ unidade: "LT", precoVenda: 13.9, codigoBarras: "7891000000013" });
    // Foto: public só tem URL; o base64 fica vazio e a URL vai em fotoUrl.
    expect(r.find((p) => p.codigoProduto === 101)).toMatchObject({ foto: "", fotoUrl: "http://127.0.0.1:3001/produtos/101.jpg" });
    expect(r.find((p) => p.codigoProduto === 102)?.fotoUrl).toBeUndefined();
  });

  it("comandas abertas: uma por comanda, soma dos itens em aberto", async () => {
    const r = comandasPdvResposta.parse(await controller.comandas(sessao7));
    const por = Object.fromEntries(r.map((c) => [c.numeroComanda.replace(/^0+/, ""), c]));
    // Seed 0004: itens por snapshot dos produtos de public (102 ×2 + 110 ×2 + 106; 113 ×3 + 108; 119 + 111).
    expect(por["10"]).toMatchObject({ numeroMesa: "4", valorTotal: 95.3 });
    expect(por["15"]).toMatchObject({ valorTotal: 60.6 });
    expect(por["22"]).toMatchObject({ valorTotal: 38.5 });
    expect(por["8"]).toBeUndefined();
  });

  it("formas do PDV com preferências do terminal 7 (seed): -1/-2 saem negativos", async () => {
    const r = formasPagamentoPdvResposta.parse(await controller.formasPdv(sessao7, { codigoTerminal: 0, codigoOperador: 0 }));
    const por = Object.fromEntries(r.map((f) => [f.codigoFormaPagto, f]));
    expect(por[1]).toMatchObject({ descricao: "DINHEIRO", permitir_troco: "S", favorito: "S", ordem: 0 });
    expect(por[104]).toMatchObject({ descricao: "PIX", favorito: "S" });
    expect(por[-2]).toMatchObject({ favorito: "S", ordem: 2 });
    expect(por[3]).toMatchObject({ escondido: "S" });
    expect(por[6]).toBeUndefined();
  });

  it("preferências: aceita 602, grava como -2 no terminal da sessão; restaurar apaga", async () => {
    const ok = preferenciasFormaPagtoResposta.parse(
      await controller.gravarPreferencia(sessao130, { codigoFormaPagto: 602, codigoTerminal: 0, codigoOperador: 0, favorito: "S", escondido: "N", ordem: 0 }),
    );
    expect(ok.success).toBe(true);
    await servico.gravarPreferencia(sessao130, { codigoFormaPagto: -2, codigoTerminal: 0, codigoOperador: 0, favorito: "N", escondido: "S", ordem: 5 });
    const linhas = await db.query<{ code: number; is_hidden: boolean; operator_id: number | null }>(
      `select pm.code, p.is_hidden, p.operator_id from pdv.payment_method_preferences p
         join pdv.payment_methods pm on pm.id = p.payment_method_id
         join pdv.terminals t on t.id = p.terminal_id where t.code = 130`,
    );
    expect(linhas).toEqual([{ code: -2, is_hidden: true, operator_id: null }]);
    const lista = await servico.formasPdv(sessao130);
    expect(lista.find((f) => f.codigoFormaPagto === -2)).toMatchObject({ escondido: "S", ordem: 5 });

    preferenciasRestaurarPadraoResposta.parse(await controller.restaurarPreferencias(sessao130, {}));
    expect((await servico.formasPdv(sessao130)).find((f) => f.codigoFormaPagto === -2)).toMatchObject({ escondido: "N", ordem: 4 });
  });

  it("preferências: favorito+escondido = 400 C; forma inexistente = 404 C", async () => {
    const falha = async (p: Promise<unknown>) => p.then(() => null, (e: ErroDoPdv) => e);
    const e400 = await falha(controller.gravarPreferencia(sessao130, { codigoFormaPagto: 1, favorito: "S", escondido: "S", ordem: 1 }));
    expect(e400?.status).toBe(400);
    expect(preferenciasFormaPagtoErro.parse(e400?.corpo).statuscode).toBe(400);
    const e404 = await falha(controller.gravarPreferencia(sessao130, { codigoFormaPagto: 555, favorito: "N", escondido: "N", ordem: 1 }));
    expect(e404?.status).toBe(404);
  });

  it("cadastros auxiliares batem com os esquemas", async () => {
    const nfce = nfceFormasPagamentoResposta.parse(await controller.nfceFormas());
    expect(nfce.data.find((f) => f.str_codigo_formapgto === "01")).toBeTruthy();
    expect(bancosResposta.parse(await controller.bancos()).length).toBeGreaterThan(0);
    const contas = contasBancariasResposta.parse(await controller.contasEmpresa(sessao7));
    expect(contas.data.total).toBe(contas.data.contas_bancarias.length);
    const adq = adquirentesCartaoResposta.parse(await controller.adquirentes());
    expect(adq[0]).toMatchObject({ str_id: "1", str_padrao: "S" });
    const band = operadorasCartaoResposta.parse(await controller.bandeiras({ str_id: "3" }));
    expect(band.map((b) => b.str_descricao)).toContain("HIPERCARD");
    const planos = planosCartaoResposta.parse(await controller.planos({ str_id: 1, n_codigoopcartao: 1 }));
    expect(planos.length).toBeGreaterThan(0);
    expect(planosCartaoResposta.parse(await controller.planos({ str_id: "1", n_codigoopcartao: "x" }))).toEqual([]);
    const ufs = cbsUfResposta.parse(await controller.ufs());
    expect(ufs.data.find((u) => u.sigla === "SP")?.codigo).toBe(35);
    const cid = cidadeResposta.parse(await controller.cidades({ uf: "sp" }));
    expect(cid.data.find((c) => c.str_codigocidade === "3550308")?.str_cidade).toBe("SAO PAULO");
    const moto = motoboyListaResposta.parse(await controller.motoboys());
    expect(moto.motoboys.map((m) => m.codigoFuncionario).sort()).toEqual([1, 2]);
  });

  it("cidade com UF inválida = 400 família C", async () => {
    const e = await controller.cidades({ uf: "SPX" }).then(() => null, (x: ErroDoPdv) => x);
    expect(e?.status).toBe(400);
    expect(cidadeErro.parse(e?.corpo).success).toBe(false);
  });
});
