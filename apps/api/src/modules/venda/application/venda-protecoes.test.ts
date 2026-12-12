import { vendaFinalizarResposta } from "@easypdv/shared";
import { afterAll, describe, expect, it } from "vitest";
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import { dbDeTeste } from "../../../test/db-de-teste";
import { LiberacaoService } from "../../liberacao/application/liberacao.service";
import { VendaRepository } from "../infrastructure/venda.repository";
import { abrirCaixaDeTeste, liberacaoFalsa } from "../test-util/cenario";
import { TotaisVendaService } from "./totais-venda.service";
import { VendaService } from "./venda.service";

// Terminais 290–296 (faixa do API-2). Proteções: redução de quantidade (op. 31), quantidade
// fracionada em produto por unidade e desconto em R$ que passa do teto depois de mexer nos itens.
const db = dbDeTeste();
const repo = new VendaRepository();
const totais = new TotaisVendaService(repo);
const lib = liberacaoFalsa();
const vendas = new VendaService(db, repo, totais, lib);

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

/** Caixa do OPERADOR (código 1, teto 5%) + venda com X-BURGUER (1001, 18,90) ×2 e X-SALADA (1002, 21,90). */
async function venda(terminal: number, servico = vendas) {
  const c = await abrirCaixaDeTeste(db, terminal);
  const nova = await servico.nova(c.sessao, { n_controlecaixa: c.cashSessionId });
  const base = { n_controlecaixa: c.cashSessionId, n_codigocupom: nova.n_codigocupom };
  await servico.adicionarItem(c.sessao, { ...base, n_codigoproduto: 1001, quantidade: 2 });
  await servico.adicionarItem(c.sessao, { ...base, n_codigoproduto: 1002, quantidade: 1 });
  return { ...c, base };
}

async function pagarEmDinheiro(cashSessionId: number, numero: number, valor: number) {
  const v = await repo.vendaPorNumero(db, cashSessionId, numero);
  await db.query(
    `insert into pdv.sale_payments (sale_id, line_number, payment_method_id, amount, operator_id, nfce_payment_type_code)
     select $1, coalesce((select max(line_number) from pdv.sale_payments where sale_id = $1), 0) + 1, pm.id, $2, o.id, '01'
       from pdv.payment_methods pm, pdv.operators o where pm.code = 1 and o.code = 1`,
    [v!.id, valor],
  );
  await db.transaction((tx) => totais.recalcular(tx, v!.id));
}

describe("PUT /venda/item — quantidade", () => {
  it("produto por unidade (UN) não aceita quantidade fracionada, nem no add nem no PUT (400)", async () => {
    const v = await venda(290);
    const e = await erroDe(vendas.adicionarItem(v.sessao, { ...v.base, n_codigoproduto: 1001, quantidade: 0.5 }));
    expect(e.status).toBe(400);
    expect(e.message).toBe("Produto vendido por unidade (UN) não aceita quantidade fracionada.");
    const e2 = await erroDe(
      vendas.atualizarItem(v.sessao, { ...v.base, n_itemproduto: 1, n_codigoproduto: 1001, quantidade: 0.001, preco: 0, estorno: "N" }),
    );
    expect(e2.status).toBe(400);
    expect(e2.message).toBe("Produto vendido por unidade (UN) não aceita quantidade fracionada.");
    // Produto por quilo (unidade fracionável / balança) aceita.
    const kg = await vendas.adicionarItem(v.sessao, { ...v.base, n_codigoproduto: 3004, quantidade: 0.512 });
    expect(kg.item.valores.quantidade).toBe(0.512);
  });

  it("reduzir quantidade pede a liberação do estorno de item (op. 31) com o id_liberacao; aumentar é livre", async () => {
    const v = await venda(291);
    const antes = lib.chamadas.length;
    await vendas.atualizarItem(v.sessao, { ...v.base, n_itemproduto: 1, n_codigoproduto: 1001, quantidade: 5, preco: 0, estorno: "N" });
    expect(lib.chamadas.length).toBe(antes);

    const r = await vendas.atualizarItem(v.sessao, {
      ...v.base,
      n_itemproduto: 1,
      n_codigoproduto: 1001,
      quantidade: 1,
      preco: 0,
      estorno: "N",
      id_liberacao: "44",
    });
    expect(r.item!.valores.quantidade).toBe(1);
    const linha = await repo.vendaPorNumero(db, v.cashSessionId, v.base.n_codigocupom);
    expect(lib.chamadas.length).toBe(antes + 1);
    expect(lib.chamadas.at(-1)).toEqual({ codigoOperacao: 31, idLiberacao: 44, saleId: linha!.id });
  });

  it("com a LiberacaoService real, reduzir sem id_liberacao dá 403 e não altera o item", async () => {
    const real = new VendaService(db, repo, totais, LiberacaoService.criar(db));
    const v = await venda(292, real);
    const e = await erroDe(
      real.atualizarItem(v.sessao, { ...v.base, n_itemproduto: 1, n_codigoproduto: 1001, quantidade: 1, preco: 0, estorno: "N" }),
    );
    expect(e.status).toBe(403);
    const item = await repo.item(db, (await repo.vendaPorNumero(db, v.cashSessionId, v.base.n_codigocupom))!.id, 1);
    expect(Number(item!.quantity)).toBe(2);
  });
});

describe("finalizar — desconto em R$ acima do teto depois de mexer nos itens", () => {
  it("R$ 2,98 (4,99% de 59,70, dentro do teto) vira 13,61% ao estornar o X-BURGUER: finalizar recusa (409) até reaplicar", async () => {
    const v = await venda(293);
    const antes = lib.chamadas.length;
    await vendas.desconto(v.sessao, { ...v.base, tipo_operacao: "DESCONTO", tipo_desconto: "R$", n_desc_acre_porc_geral: 0, n_desc_acre_dinh_geral: 2.98 });
    expect(lib.chamadas.length).toBe(antes); // 4,99% ≤ 5%: sem liberação
    await vendas.atualizarItem(v.sessao, { ...v.base, n_itemproduto: 1, n_codigoproduto: 1001, quantidade: 0, preco: 0, estorno: "S" });
    await pagarEmDinheiro(v.cashSessionId, v.base.n_codigocupom, 50);

    const e = await erroDe(vendas.finalizarRota(v.sessao, v.base));
    expect(e.status).toBe(409);
    expect(e.message).toBe(
      "Desconto de 13,61% passou do limite de 5% do operador depois da alteração dos itens. Reaplique o desconto para pedir a liberação.",
    );
    // Também pelo contrato usado pelo /nfce/emitir.
    const e2 = await erroDe(
      db.transaction((tx) => vendas.finalizar(tx, { sessao: v.sessao, cashSessionId: v.cashSessionId, saleNumber: v.base.n_codigocupom })),
    );
    expect(e2.status).toBe(409);

    // Reaplicado dentro do teto: finaliza.
    await vendas.desconto(v.sessao, { ...v.base, tipo_operacao: "DESCONTO", tipo_desconto: "R$", n_desc_acre_porc_geral: 0, n_desc_acre_dinh_geral: 1 });
    const f = vendaFinalizarResposta.parse(await vendas.finalizarRota(v.sessao, v.base));
    expect(f).toMatchObject({ status: "closed", total_liquido: 20.9 });
  });

  it("desconto que já passou pela liberação (op. 32) ao ser aplicado não é barrado na finalização", async () => {
    const v = await venda(294);
    await vendas.desconto(v.sessao, {
      ...v.base,
      tipo_operacao: "DESCONTO",
      tipo_desconto: "R$",
      n_desc_acre_porc_geral: 0,
      n_desc_acre_dinh_geral: 10,
      id_liberacao: "55",
    });
    expect(lib.chamadas.at(-1)).toMatchObject({ codigoOperacao: 32, idLiberacao: 55 });
    await vendas.atualizarItem(v.sessao, { ...v.base, n_itemproduto: 1, n_codigoproduto: 1001, quantidade: 0, preco: 0, estorno: "S" });
    await pagarEmDinheiro(v.cashSessionId, v.base.n_codigocupom, 50);
    const f = vendaFinalizarResposta.parse(await vendas.finalizarRota(v.sessao, v.base));
    expect(f).toMatchObject({ status: "closed", total_liquido: 11.9 });
  });

  it("remover o desconto limpa o registro de quem aplicou/liberou", async () => {
    const v = await venda(295);
    await vendas.desconto(v.sessao, { ...v.base, tipo_operacao: "DESCONTO", tipo_desconto: "R$", n_desc_acre_porc_geral: 0, n_desc_acre_dinh_geral: 10, id_liberacao: "56" });
    await vendas.desconto(v.sessao, { ...v.base, tipo_operacao: "DESCONTO", tipo_desconto: "R$", n_desc_acre_porc_geral: 0, n_desc_acre_dinh_geral: 0 });
    const s = await db.one<{ a: number | null; l: number | null }>(
      `select adjustment_operator_id as a, adjustment_released_by_operator_id as l from pdv.sales where cash_session_id = $1 and number = $2`,
      [v.cashSessionId, v.base.n_codigocupom],
    );
    expect(s).toEqual({ a: null, l: null });
  });
});
