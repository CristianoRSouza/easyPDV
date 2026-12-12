/**
 * Venda lendo o catálogo de `public` (migração 0005, docs/decisoes.md item 12): o item guarda o
 * produto por snapshot + product_public_id, sem FK. Terminais 260–262 (faixa do API-2).
 * Produtos de teste em public: db/test-support/public-test-data.sql.
 */
import { vendaItemAddResposta } from "@easypdv/shared";
import { afterAll, describe, expect, it } from "vitest";
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import { dbDeTeste } from "../../../test/db-de-teste";
import { NcmService } from "../../nfce/application/ncm.service";
import { NfceRepository } from "../../nfce/infrastructure/nfce.repository";
import { VendaRepository } from "../infrastructure/venda.repository";
import { abrirCaixaDeTeste, liberacaoFalsa } from "../test-util/cenario";
import { TotaisVendaService } from "./totais-venda.service";
import { VendaLeituraService } from "./venda-leitura.service";
import { VendaService } from "./venda.service";

const db = dbDeTeste();
const repo = new VendaRepository();
const vendas = new VendaService(db, repo, new TotaisVendaService(repo), liberacaoFalsa());

afterAll(() => db.onModuleDestroy());

async function erroDe(p: Promise<unknown>): Promise<ErroDoPdv> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ErroDoPdv) return e;
    throw e;
  }
  throw new Error("esperava ErroDoPdv");
}

async function vendaAberta(terminal: number) {
  const c = await abrirCaixaDeTeste(db, terminal);
  const nova = await vendas.nova(c.sessao, { n_controlecaixa: c.cashSessionId });
  return { ...c, base: { n_controlecaixa: c.cashSessionId, n_codigocupom: nova.n_codigocupom } };
}

describe("venda com produtos de public", () => {
  it("grava o snapshot do produto (código, nome, unidade, fiscal) e o id de public, sem product_id", async () => {
    const v = await vendaAberta(260);
    const r = vendaItemAddResposta.parse(await vendas.adicionarItem(v.sessao, { ...v.base, n_codigoproduto: 110, quantidade: 2 }));
    expect(r.item).toMatchObject({ n_codigoproduto: 110, str_codigoproduto: "110", str_descricao: "Refrigerante Lata 350ml" });
    expect(r.totais.totais).toMatchObject({ total_bruto: 15 });

    const linha = await db.one<{
      product_id: number | null;
      product_public_id: string;
      product_catalog_code: number;
      unit_symbol: string;
      ncm: string;
      cfop: string;
      cest: string;
      tax_origin: number;
      is_fractional: boolean;
    }>(
      `select si.product_id, si.product_public_id, si.product_catalog_code, si.unit_symbol, si.ncm, si.cfop, si.cest,
              si.tax_origin, si.is_fractional
         from pdv.sale_items si join pdv.sales s on s.id = si.sale_id
        where s.cash_session_id = $1 and s.number = $2`,
      [v.base.n_controlecaixa, v.base.n_codigocupom],
    );
    const publico = await db.one<{ id: string }>(`select id from public.products where legacy_code = 110`);
    expect(linha).toEqual({
      product_id: null,
      product_public_id: publico!.id,
      product_catalog_code: 110,
      unit_symbol: "UN",
      ncm: "22021000",
      cfop: "5102",
      cest: "0300700",
      tax_origin: 0,
      is_fractional: false,
    });
  });

  it("produto sem product_fiscal: CFOP padrão 5102 e NCM vazio, que o /nfce/validar-ncm acusa", async () => {
    const v = await vendaAberta(261);
    await vendas.adicionarItem(v.sessao, { ...v.base, n_codigoproduto: 101, quantidade: 1 });
    await vendas.adicionarItem(v.sessao, { ...v.base, n_codigoproduto: 121, quantidade: 1 });

    const fiscal = await new VendaLeituraService().obterParaFiscal(db, v.base.n_controlecaixa, v.base.n_codigocupom);
    expect(fiscal!.items.map((i) => [i.productCode, i.ncm, i.cfop, i.unit])).toEqual([
      ["101", "21069090", "5102", "UN"],
      ["121", null, "5102", "UN"],
    ]);

    const ncm = await new NcmService(db, new NfceRepository()).validarVenda({
      ...v.base,
      codigo_loja: 1,
      codigo_terminal: 261,
      n_controleorcamento: 0,
      n_codigoorcamento: 0,
    });
    expect(ncm.data).toMatchObject({ tem_pendencias: true, total_itens_pendentes: 1 });
    expect(ncm.data.itens[0]).toMatchObject({ n_codigoproduto: 121, str_ncm: "", n_itemproduto: 2 });
  });

  it("inativo não vende (404); escondido da grade vende pelo código; unidade fracionável aceita peso", async () => {
    const v = await vendaAberta(262);
    expect((await erroDe(vendas.adicionarItem(v.sessao, { ...v.base, n_codigoproduto: 123, quantidade: 1 }))).status).toBe(404);
    expect((await erroDe(vendas.adicionarItem(v.sessao, { ...v.base, n_codigoproduto: 7003, quantidade: 1 }))).status).toBe(404);

    const escondido = await vendas.adicionarItem(v.sessao, { ...v.base, n_codigoproduto: 7002, quantidade: 1 });
    expect(escondido.item).toMatchObject({ n_codigoproduto: 7002, str_descricao: "COPO DESCARTAVEL" });

    const chopp = await vendas.adicionarItem(v.sessao, { ...v.base, n_codigoproduto: 113, quantidade: 0.3 });
    expect(chopp.item.valores.quantidade).toBe(0.3);
    expect((await erroDe(vendas.adicionarItem(v.sessao, { ...v.base, n_codigoproduto: 101, quantidade: 0.5 }))).status).toBe(400);
  });
});
