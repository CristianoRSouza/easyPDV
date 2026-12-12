import {
  vendaAbertaResposta,
  vendaClienteAtualizarResposta,
  vendaDescontoResposta,
  vendaEstornarResposta,
  vendaFinalizarResposta,
  vendaItemAddResposta,
  vendaItemAtualizarResposta,
  vendaNovaResposta,
} from "@easypdv/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import { dbDeTeste } from "../../../test/db-de-teste";
import { VendaController } from "../http/venda.controller";
import { VendaRepository } from "../infrastructure/venda.repository";
import { abrirCaixaDeTeste, liberacaoFalsa } from "../test-util/cenario";
import { TotaisVendaService } from "./totais-venda.service";
import { VendaLeituraService } from "./venda-leitura.service";
import { VendaService } from "./venda.service";

// Terminais 201–209 (faixa do API-2).
const db = dbDeTeste();
const repo = new VendaRepository();
const totais = new TotaisVendaService(repo);
const lib = liberacaoFalsa();
const vendas = new VendaService(db, repo, totais, lib);
const controller = new VendaController(vendas);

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

/** Abre caixa + venda com X-BURGUER (1001, 18,90) ×2, X-SALADA (1002, 21,90) e COCA (via código do seed). */
async function vendaCom3Itens(terminal: number) {
  const c = await abrirCaixaDeTeste(db, terminal);
  const nova = await vendas.nova(c.sessao, { n_controlecaixa: c.cashSessionId });
  const base = { n_controlecaixa: c.cashSessionId, n_codigocupom: nova.n_codigocupom };
  await vendas.adicionarItem(c.sessao, { ...base, n_codigoproduto: 1001, quantidade: 2 });
  await vendas.adicionarItem(c.sessao, { ...base, n_codigoproduto: 1002, quantidade: 1 });
  const ult = await vendas.adicionarItem(c.sessao, { ...base, n_codigoproduto: 1006, quantidade: 1 });
  return { ...c, base, nova, ult };
}

describe("VendaService — nova e aberta", () => {
  let c: Awaited<ReturnType<typeof abrirCaixaDeTeste>>;
  beforeAll(async () => {
    c = await abrirCaixaDeTeste(db, 201);
  });

  it("sem venda: /venda/aberta devolve Success:false e cupom 0", async () => {
    const r = await vendas.aberta(c.sessao, { N_ControleCaixa: c.cashSessionId });
    expect(vendaAbertaResposta.parse(r)).toMatchObject({ venda: { Success: false, Header: { N_CodigoCupom: 0 }, Itens: [] }, totais: null });
  });

  it("cria a venda com número 1 do caixa, consumidor e vendedor do caixa", async () => {
    const r = vendaNovaResposta.parse(await vendas.nova(c.sessao, { n_controlecaixa: c.cashSessionId, n_codigooperador: 99 }));
    expect(r).toMatchObject({
      n_codigocupom: 1,
      str_codigocupom: "000001",
      n_controlecaixa: c.cashSessionId,
      cliente: { codigo: "9-9999", nome: "CONSUMIDOR" },
      vendedor: { codigo: 1, nome: "MARIA OLIVEIRA" },
    });
    expect(r.d_data).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
  });

  it("recusa segunda venda aberta no mesmo caixa (409) sem consumir número", async () => {
    const e = await erroDe(vendas.nova(c.sessao, { n_controlecaixa: c.cashSessionId }));
    expect(e.status).toBe(409);
    const cs = await db.one<{ last_sale_number: number }>(`select last_sale_number from pdv.cash_sessions where id = $1`, [c.cashSessionId]);
    expect(cs!.last_sale_number).toBe(1);
  });

  it("caixa de outro terminal ou inexistente → 400 com a mensagem do Delphi", async () => {
    const outro = await abrirCaixaDeTeste(db, 202);
    const e = await erroDe(vendas.nova(c.sessao, { n_controlecaixa: outro.cashSessionId }));
    expect(e.status).toBe(400);
    expect(e.message).toBe("Caixa não está aberto ou controle inválido");
  });

  it("aberta devolve cabeçalho e totais", async () => {
    const r = vendaAbertaResposta.parse(await vendas.aberta(c.sessao, { N_ControleCaixa: c.cashSessionId }));
    expect(r.venda.Success).toBe(true);
    if (r.venda.Success) {
      expect(r.venda.Header).toMatchObject({ N_CodigoCupom: 1, STR_CodigoCliente: "9-9999", STR_DoctoCliente: "", NomeVendedor: "MARIA OLIVEIRA" });
    }
    expect(r.totais?.totais.total_liquido).toBe(0);
  });

  it("controller: corpo inválido → 400 na família A; caixa errado também em A", async () => {
    const e = await erroDe(controller.nova(c.sessao, {}));
    expect(e.status).toBe(400);
    expect(e.corpo).toEqual({ success: false, erro: expect.stringContaining("n_controlecaixa") });
    const e2 = await erroDe(controller.aberta(c.sessao, { N_ControleCaixa: "x" }));
    expect(e2.corpo).toMatchObject({ success: false, statuscode: 400 });
  });
});

describe("VendaService — itens, desconto, totais", () => {
  it("adiciona itens com preço do cadastro e totaliza em centavos", async () => {
    const v = await vendaCom3Itens(203);
    const r = vendaItemAddResposta.parse(v.ult);
    expect(r.item).toMatchObject({ n_itemproduto: 3, n_codigoproduto: 1006, str_codigoproduto: "1006", str_descricao: "MISTO QUENTE" });
    expect(r.totais.totais).toMatchObject({ total_bruto: 71.7, total_liquido: 71.7, qtd_itens: 3, qtd_mercadorias: 4 });
  });

  it("produto inexistente → 404; venda de outro terminal → 404", async () => {
    const v = await vendaCom3Itens(204);
    const e = await erroDe(vendas.adicionarItem(v.sessao, { ...v.base, n_codigoproduto: 999999, quantidade: 1 }));
    expect(e.status).toBe(404);
    const outro = await abrirCaixaDeTeste(db, 205);
    const e2 = await erroDe(vendas.adicionarItem(outro.sessao, { ...v.base, n_codigoproduto: 1001, quantidade: 1 }));
    expect(e2.status).toBe(404);
    expect((await erroDe(controller.adicionarItem(outro.sessao, { ...v.base, n_codigoproduto: 1001 }))).corpo).toEqual({
      success: false,
      statusCode: 404,
      msgErro: "Venda não encontrada.",
    });
  });

  it("desconto de 10% rateado, alteração de quantidade e estorno de item", async () => {
    const v = await vendaCom3Itens(206);
    const d = vendaDescontoResposta.parse(
      await vendas.desconto(v.sessao, { ...v.base, tipo_operacao: "DESCONTO", tipo_desconto: "%", n_desc_acre_porc_geral: 10, n_desc_acre_dinh_geral: 0 }),
    );
    expect(d.totais_recalculados.totais.total_liquido).toBe(64.53);
    expect(d.totais_recalculados.descontos).toMatchObject({ desc_acre_porc_prod: -10, desc_acre_dinh_prod: -7.17, str_tipo_desconto: "%" });
    expect(d.itens!.reduce((s, i) => s + Math.round(i.valores.desconto * 100), 0)).toBe(717);
    // 10% passa do teto do OPERADOR (5%) → pede liberação 32 (sem id: o próprio operador).
    expect(lib.chamadas.at(-1)).toMatchObject({ codigoOperacao: 32 });

    const q = vendaItemAtualizarResposta.parse(
      await vendas.atualizarItem(v.sessao, { ...v.base, n_itemproduto: 1, n_codigoproduto: 1001, quantidade: 3, preco: 0, estorno: "N" }),
    );
    expect(q.item!.valores.quantidade).toBe(3);
    expect(q.totais!.totais.total_bruto).toBe(90.6);
    expect(q.totais!.totais.total_liquido).toBe(81.54);

    const est = vendaItemAtualizarResposta.parse(
      await vendas.atualizarItem(v.sessao, { ...v.base, n_itemproduto: 2, n_codigoproduto: 1002, quantidade: 0, preco: 0, estorno: "S" }),
    );
    expect(est.totais!.totais).toMatchObject({ total_bruto: 68.7, qtd_itens: 2 });
    expect(lib.chamadas.at(-1)).toMatchObject({ codigoOperacao: 31 });
    const e = await erroDe(vendas.atualizarItem(v.sessao, { ...v.base, n_itemproduto: 2, n_codigoproduto: 1002, quantidade: 0, preco: 0, estorno: "S" }));
    expect(e.status).toBe(409);

    const ab = vendaAbertaResposta.parse(await vendas.aberta(v.sessao, { N_ControleCaixa: v.cashSessionId }));
    if (!ab.venda.Success) throw new Error("venda deveria existir");
    expect(ab.venda.Itens.map((i) => i.str_estornado)).toEqual(["N", "S", "N"]);

    // Remover desconto = DESCONTO R$ 0.
    const rem = await vendas.desconto(v.sessao, { ...v.base, tipo_operacao: "DESCONTO", tipo_desconto: "R$", n_desc_acre_porc_geral: 0, n_desc_acre_dinh_geral: 0 });
    expect(rem.totais_recalculados.totais.total_liquido).toBe(68.7);
  });

  it("desconto dentro do teto não pede liberação; inválido → 400 na família C'", async () => {
    const v = await vendaCom3Itens(207);
    const antes = lib.chamadas.length;
    await vendas.desconto(v.sessao, { ...v.base, tipo_operacao: "DESCONTO", tipo_desconto: "R$", n_desc_acre_porc_geral: 0, n_desc_acre_dinh_geral: 3 });
    expect(lib.chamadas.length).toBe(antes);
    const e = await erroDe(
      controller.desconto(v.sessao, { ...v.base, tipo_operacao: "DESCONTO", tipo_desconto: "R$", n_desc_acre_dinh_geral: 500 }),
    );
    expect(e.corpo).toEqual({ success: false, statuscode: 400, erro: expect.stringContaining("maior que o total") });
    const ac = await vendas.desconto(v.sessao, { ...v.base, tipo_operacao: "ACRESCIMO", tipo_desconto: "R$", n_desc_acre_porc_geral: 0, n_desc_acre_dinh_geral: 1.3 });
    expect(ac.totais_recalculados.totais.total_liquido).toBe(73);
  });
});

describe("VendaService — cliente, estorno, finalizar e leitura fiscal", () => {
  it("troca o cliente antes dos pagamentos e bloqueia depois", async () => {
    const v = await vendaCom3Itens(208);
    const r = vendaClienteAtualizarResposta.parse(await vendas.atualizarCliente(v.sessao, { ...v.base, codigo_cliente: "1-0001" }));
    expect(r.data.codigo_cliente).toBe("1-0001");
    expect((await erroDe(vendas.atualizarCliente(v.sessao, { ...v.base, codigo_cliente: "2-0002" }))).status).toBe(400);
    expect((await erroDe(controller.atualizarCliente(v.sessao, { ...v.base, codigo_cliente: "8-8888" }))).corpo).toMatchObject({
      success: false,
      statusCode: 404,
      data: null,
    });
    const venda = await repo.vendaPorNumero(db, v.cashSessionId, v.nova.n_codigocupom);
    await db.query(
      `insert into pdv.sale_payments (sale_id, line_number, payment_method_id, amount, operator_id)
       select $1, 1, pm.id, 10, o.id from pdv.payment_methods pm, pdv.operators o where pm.code = 1 and o.code = 1`,
      [venda!.id],
    );
    expect((await erroDe(vendas.atualizarCliente(v.sessao, { ...v.base, codigo_cliente: "1-0002" }))).status).toBe(409);
  });

  it("finalizar: 409 sem pagamento suficiente, fecha quando pago e é idempotente; leitura fiscal em centavos", async () => {
    const v = await vendaCom3Itens(209);
    const e = await erroDe(vendas.finalizarRota(v.sessao, v.base));
    expect(e.status).toBe(409);
    expect(e.message).toBe("Pagamentos não cobrem o total da venda. Falta R$ 71,70.");

    const venda = await repo.vendaPorNumero(db, v.cashSessionId, v.nova.n_codigocupom);
    await db.query(
      `insert into pdv.sale_payments (sale_id, line_number, payment_method_id, amount, operator_id, nfce_payment_type_code)
       select $1, 1, pm.id, 100, o.id, '01' from pdv.payment_methods pm, pdv.operators o where pm.code = 1 and o.code = 1`,
      [venda!.id],
    );
    await db.transaction((tx) => totais.recalcular(tx, venda!.id));

    const f = vendaFinalizarResposta.parse(await vendas.finalizarRota(v.sessao, v.base));
    expect(f).toMatchObject({ status: "closed", total_liquido: 71.7, total_pago: 100, troco: 28.3, msgerro: "" });
    const again = await db.transaction((tx) =>
      new VendaService().finalizar(tx, { sessao: v.sessao, cashSessionId: v.cashSessionId, saleNumber: v.nova.n_codigocupom }),
    );
    expect(again).toMatchObject({ jaEstavaFechada: true, totalLiquidoCentavos: 7170, totalPagoCentavos: 10000, trocoCentavos: 2830 });

    const fiscal = await new VendaLeituraService().obterParaFiscal(db, v.cashSessionId, v.nova.n_codigocupom);
    expect(fiscal).toMatchObject({
      status: "closed",
      terminalCode: 209,
      customer: null,
      payments: [{ methodCode: 1, description: "DINHEIRO", tPag: "01", amountCentavos: 10000 }],
      totals: { grossCentavos: 7170, netCentavos: 7170, paidCentavos: 10000, changeCentavos: 2830 },
    });
    expect(fiscal!.items.map((i) => [i.productCode, i.quantity, i.totalCentavos, i.ncm, i.cfop, i.unit])).toEqual([
      ["1001", 2, 3780, "21069090", "5102", "UN"],
      ["1002", 1, 2190, "21069090", "5102", "UN"],
      ["1006", 1, 1200, "21069090", "5102", "UN"],
    ]);
    expect(await new VendaLeituraService().obterParaFiscal(db, v.cashSessionId, 999)).toBeNull();

    // Venda fechada não aceita mais itens.
    expect((await erroDe(vendas.adicionarItem(v.sessao, { ...v.base, n_codigoproduto: 1001, quantidade: 1 }))).status).toBe(409);
  });

  it("estornar: registra operador e liberador (op. 30), bloqueia com TEF aprovado e repetido", async () => {
    const v = await vendaCom3Itens(201);
    const venda = await repo.vendaPorNumero(db, v.cashSessionId, v.nova.n_codigocupom);
    await db.query(
      `insert into pdv.tef_transactions (terminal_id, store_id, sale_id, nsu, transaction_type, amount, payload)
       values ($1, 1, $2, $3, 'debit', 10, '{}')`,
      [v.terminalId, venda!.id, String(Date.now()).slice(-9)],
    );
    const corpo = { ...v.base, n_codigooperador: 1, n_codigooperador_liberacao: 1, motivo_cancelamento: "Cliente desistiu da compra no caixa" };
    expect((await erroDe(vendas.estornar(v.sessao, corpo))).status).toBe(409);
    await db.query(`update pdv.tef_transactions set status = 'cancelled', cancelled_at = now() where sale_id = $1`, [venda!.id]);

    const r = vendaEstornarResposta.parse(await vendas.estornar(v.sessao, { ...corpo, id_liberacao: "77" }));
    expect(r).toMatchObject({ operacao: "ESTORNO", n_codigooperador: 1, n_codigooperador_liberacao: 5 });
    expect(lib.chamadas.at(-1)).toMatchObject({ codigoOperacao: 30, idLiberacao: 77, saleId: venda!.id });
    const s = await db.one<{ status: string; cancel_reason: string; liberou: number }>(
      `select s.status, s.cancel_reason, o.code as liberou
         from pdv.sales s join pdv.operators o on o.id = s.cancel_released_by_operator_id where s.id = $1`,
      [venda!.id],
    );
    expect(s).toEqual({ status: "cancelled", cancel_reason: "Cliente desistiu da compra no caixa", liberou: 5 });
    expect((await erroDe(vendas.estornar(v.sessao, corpo))).status).toBe(409);
    expect((await erroDe(controller.estornar(v.sessao, { ...corpo, motivo_cancelamento: "curto" }))).corpo).toMatchObject({
      success: false,
      statusCode: 400,
    });
    // Depois do estorno, /venda/aberta não acha mais venda e /venda/nova cria a 2.
    const ab = await vendas.aberta(v.sessao, { N_ControleCaixa: v.cashSessionId });
    expect(ab.venda.Success).toBe(false);
    expect((await vendas.nova(v.sessao, { n_controlecaixa: v.cashSessionId })).n_codigocupom).toBe(2);
  });
});
