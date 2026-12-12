import {
  tefAtivarPinpadResposta,
  tefCancelarTransacaoResposta,
  tefEventosResposta,
  tefFinalizarTransacaoRequisicao,
  tefFinalizarTransacaoResposta,
  tefReimprimirComprovanteResposta,
} from "@easypdv/shared";
import { afterAll, describe, expect, it } from "vitest";
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import { dbDeTeste } from "../../../test/db-de-teste";
import type { Impressora } from "../../impressao/domain/impressora";
import { PagamentoService } from "../../pagamento/application/pagamento.service";
import { PagamentoRepository } from "../../pagamento/infrastructure/pagamento.repository";
import { TotaisVendaService } from "../../venda/application/totais-venda.service";
import { VendaService } from "../../venda/application/venda.service";
import { VendaRepository } from "../../venda/infrastructure/venda.repository";
import { abrirCaixaDeTeste, liberacaoFalsa } from "../../venda/test-util/cenario";
import { TefController } from "../http/tef.controller";
import { TefRepository } from "../infrastructure/tef.repository";
import { TefService } from "./tef.service";

// Terminais 221–229 (faixa do API-2).
const db = dbDeTeste();
const vrepo = new VendaRepository();
const prepo = new PagamentoRepository();
const totais = new TotaisVendaService(vrepo);
const lib = liberacaoFalsa();
const vendas = new VendaService(db, vrepo, totais, lib);
const pagamentos = new PagamentoService(db, prepo, vrepo, vendas, totais, lib);
const impressos: Array<{ titulo: string; linhas: string[]; terminalCode: number }> = [];
const impressora: Impressora = { imprimir: async (p) => void impressos.push(p) };
const tef = new TefService(db, new TefRepository(), prepo, vrepo, vendas, totais, impressora);
const controller = new TefController(tef);

afterAll(() => db.onModuleDestroy());

let seq = 0;
/** NSU novo a cada execução (a idempotência é por terminal+NSU e o banco é persistente). */
const nsuNovo = () => `${Date.now() % 1_000_000_000}${seq++}`.slice(-9).padStart(9, "1");

async function erroDe(p: Promise<unknown>): Promise<ErroDoPdv> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ErroDoPdv) return e;
    throw e;
  }
  throw new Error("esperava ErroDoPdv");
}

function transacaoDe(terminal: number, nsu: string) {
  return db.one<{ status: string; sale_payment_id: number | null; sale_id: number | null }>(
    `select t.status, t.sale_payment_id, t.sale_id from pdv.tef_transactions t
       join pdv.terminals te on te.id = t.terminal_id where te.code = $1 and t.nsu = $2`,
    [terminal, nsu.replace(/^0+/, "")],
  );
}

function corpoCancelar(v: { base: { n_controlecaixa: number; n_codigocupom: number } }, nsu: string, valor: number) {
  return {
    N_ControleCaixa: v.base.n_controlecaixa,
    N_CodigoCupom: v.base.n_codigocupom,
    CodigoLoja: 1,
    origem_venda: "PDV",
    valor,
    tef_nsu: nsu,
    tef_cod_autorizacao: "AUT123",
    tef_bandeira: "MASTERCARD",
    tef_tipo_transacao: "DEBITO",
    tef_qtd_parcelas: 1,
    tef_payload: { canceled: true, charge: {}, errors: [], status: "FINISHED" },
  };
}

async function venda(terminal: number) {
  const c = await abrirCaixaDeTeste(db, terminal);
  const nova = await vendas.nova(c.sessao, { n_controlecaixa: c.cashSessionId });
  const base = { n_controlecaixa: c.cashSessionId, n_codigocupom: nova.n_codigocupom };
  await vendas.adicionarItem(c.sessao, { ...base, n_codigoproduto: 1001, quantidade: 2 });
  await vendas.adicionarItem(c.sessao, { ...base, n_codigoproduto: 1002, quantidade: 1 });
  await vendas.adicionarItem(c.sessao, { ...base, n_codigoproduto: 1006, quantidade: 1 });
  return { ...c, base };
}

const charge = (nsu: string, valor: number) => ({
  success: true,
  isApproved: true,
  charge: {
    nsu,
    amount: Math.round(valor * 100),
    acquirerName: "ADITUM",
    brand: "MASTERCARD",
    authorizationCode: "AUT123",
    merchantReceipt: ["LOJA SABOR DA ESQUINA", `NSU ${nsu}`],
    cardholderReceipt: ["VIA CLIENTE", `NSU ${nsu}`],
  },
});

function corpoFinalizar(v: { base: { n_controlecaixa: number; n_codigocupom: number } }, nsu: string, valor: number, tipo = "DEBITO") {
  return tefFinalizarTransacaoRequisicao.parse({
    N_ControleCaixa: v.base.n_controlecaixa,
    N_CodigoCupom: v.base.n_codigocupom,
    CodigoLoja: 1,
    origem_venda: "PDV",
    valor,
    tef_nsu: nsu,
    tef_cod_autorizacao: "AUT123",
    tef_bandeira: "MASTERCARD",
    tef_tipo_transacao: tipo,
    tef_qtd_parcelas: 1,
    tef_payload: charge(nsu, valor),
  });
}

describe("TefService", () => {
  it("ativar-pinpad devolve token e pinpad_body válidos (config da loja)", async () => {
    const c = await abrirCaixaDeTeste(db, 221);
    const r = tefAtivarPinpadResposta.parse(await tef.ativarPinpad(c.sessao, { codigo_terminal: 221, CodigoLoja: 1 }));
    expect(r.aditum_token).toBe("SIMULADO-TOKEN-ADITUM-0001");
    expect(JSON.parse(r.pinpad_body)).toMatchObject({ cnpj: "11222333000181", activationCode: "SIMULADO-ACTIVATION-0001" });
    const e = await erroDe(controller.ativarPinpad(c.sessao, { codigo_terminal: 221, CodigoLoja: 99 }));
    expect(e.corpo).toMatchObject({ success: false, statuscode: 404 });
  });

  it("finalizar-transacao cria o pagamento uma vez só; cancelar libera a exclusão", async () => {
    const v = await venda(222);
    const nsu = nsuNovo();
    const r = tefFinalizarTransacaoResposta.parse(await tef.finalizarTransacao(v.sessao, corpoFinalizar(v, `000${nsu}`, 30)));
    expect(r).toMatchObject({ transacao_aprovada: true, N_CodigoCupom: v.base.n_codigocupom });
    // Repetir (com outro padding) não duplica.
    await tef.finalizarTransacao(v.sessao, corpoFinalizar(v, nsu, 30));
    const lista = (await pagamentos.listar(v.sessao, v.base)).data;
    expect(lista).toHaveLength(1);
    expect(lista[0].base).toMatchObject({ N_Cod_FormaPagto: 6, STR_DescFormaPagto: "CARTAO", Valor: 30 });
    expect(lista[0].tef).toMatchObject({ NSU: nsu.replace(/^0+/, ""), DescricaoDCP: "DÉBITO", OperadoraCartao: "MASTERCARD", Adquirente: "ADITUM" });
    expect(lista[0].tef.TefVinculado).not.toBe("");
    const sale = await vrepo.vendaPorNumero(db, v.cashSessionId, v.base.n_codigocupom);
    expect(sale).toMatchObject({ paid_total: 30 });

    const del = { ...v.base, n_cod_formapagto: 6, n_itemformapagto: lista[0].base.N_ItemFormaPagto, n_codigoareceber: lista[0].base.N_CodigoAReceber };
    expect((await erroDe(pagamentos.excluir(v.sessao, del))).status).toBe(409);

    const canc = tefCancelarTransacaoResposta.parse(
      await tef.cancelarTransacao(v.sessao, {
        N_ControleCaixa: v.base.n_controlecaixa,
        N_CodigoCupom: v.base.n_codigocupom,
        CodigoLoja: 1,
        origem_venda: "PDV",
        valor: 30,
        tef_nsu: nsu.padStart(9, "0"),
        tef_cod_autorizacao: "AUT123",
        tef_bandeira: "MASTERCARD",
        tef_tipo_transacao: "DEBITO",
        tef_qtd_parcelas: 1,
        tef_payload: { canceled: true, charge: {}, errors: [], status: "FINISHED" },
      }),
    );
    expect(canc.transacao_aprovada).toBe(false);
    // Venda aberta: o cancelamento tira o pagamento da venda e dos totais na mesma transação.
    expect((await pagamentos.listar(v.sessao, v.base)).data).toHaveLength(0);
    expect(await vrepo.vendaPorNumero(db, v.cashSessionId, v.base.n_codigocupom)).toMatchObject({ paid_total: 0 });
    expect(await transacaoDe(222, nsu)).toMatchObject({ status: "cancelled", sale_payment_id: null, sale_id: sale!.id });
    // O front legado manda o delete logo depois: idempotente (o lançamento já saiu pelo cancelamento TEF).
    expect(await pagamentos.excluir(v.sessao, del)).toMatchObject({ success: true, operacao: "EXCLUSAO", n_itemformapagto: del.n_itemformapagto });
    expect((await erroDe(pagamentos.excluir(v.sessao, { ...del, n_codigoareceber: "999999999" }))).status).toBe(404);
    // O mesmo NSU, já cancelado, não vira pagamento de novo.
    expect((await erroDe(tef.finalizarTransacao(v.sessao, corpoFinalizar(v, nsu, 30)))).status).toBe(409);
  });

  it("autorização acima do saldo fica gravada sem pagamento (conciliação)", async () => {
    const v = await venda(223);
    const nsu = nsuNovo();
    const e = await erroDe(tef.finalizarTransacao(v.sessao, corpoFinalizar(v, nsu, 500, "CREDITO_PARCELADO_ADM")));
    expect(e.status).toBe(409);
    expect(e.message).toContain(`NSU ${nsu}`);
    const t = await db.one<{ status: string; sale_payment_id: number | null; transaction_type: string }>(
      `select t.status, t.sale_payment_id, t.transaction_type from pdv.tef_transactions t
         join pdv.terminals te on te.id = t.terminal_id where te.code = 223 and t.nsu = $1`,
      [nsu],
    );
    expect(t).toEqual({ status: "approved", sale_payment_id: null, transaction_type: "credit_installment_issuer" });
    // Venda que não é do terminal: a autorização também fica, sem venda.
    const outro = await abrirCaixaDeTeste(db, 224);
    expect((await erroDe(tef.finalizarTransacao(outro.sessao, corpoFinalizar(v, nsuNovo(), 10)))).status).toBe(404);
  });

  it("reimprime do payload ou do gravado; sem comprovante → 404 com reimpressao_ok:false", async () => {
    const v = await venda(225);
    const nsu = nsuNovo();
    await tef.finalizarTransacao(v.sessao, corpoFinalizar(v, nsu, 10));
    const r = tefReimprimirComprovanteResposta.parse(await tef.reimprimir(v.sessao, { tef_nsu: nsu, tef_payload: {} }));
    expect(r).toMatchObject({ reimpressao_ok: true, tef_nsu: nsu });
    expect(impressos.at(-1)).toMatchObject({ titulo: `COMPROVANTE TEF NSU ${nsu}`, terminalCode: 225 });
    expect(impressos.at(-1)!.linhas).toContain("--- VIA CLIENTE ---");
    await tef.reimprimir(v.sessao, { tef_nsu: "987", tef_payload: { cardholderReceipt: ["X"] } });
    expect(impressos.at(-1)!.linhas).toEqual(["--- VIA CLIENTE ---", "X"]);
    const e = await erroDe(controller.reimprimir(v.sessao, { tef_nsu: "99999999998", tef_payload: {} }));
    expect(e.corpo).toEqual({ success: false, statuscode: 404, msgerro: "Comprovante não encontrado para o NSU 99999999998.", reimpressao_ok: false });
  });

  it("/tef/eventos registra e atualiza o status; NSU obrigatório validado na borda", async () => {
    const v = await venda(226);
    const nsu = nsuNovo();
    await tef.finalizarTransacao(v.sessao, corpoFinalizar(v, nsu, 10));
    const r = tefEventosResposta.parse(
      await controller.eventos(v.sessao, { tipo_evento: "CANCELAMENTO", sucesso: true, tef_nsu: nsu.padStart(9, "0"), mensagem: "Cancelada no adm" }),
    );
    expect(Number(r.id_evento)).toBeGreaterThan(0);
    const t = await db.one<{ status: string }>(
      `select t.status from pdv.tef_transactions t join pdv.terminals te on te.id = t.terminal_id where te.code = 226 and t.nsu = $1`,
      [nsu],
    );
    expect(t!.status).toBe("cancelled");
    // O pagamento saiu da venda aberta (mesmo caminho do cancelar-transacao).
    expect((await pagamentos.listar(v.sessao, v.base)).data).toHaveLength(0);
    expect(await vrepo.vendaPorNumero(db, v.cashSessionId, v.base.n_codigocupom)).toMatchObject({ paid_total: 0 });
    const d = await controller.eventos(v.sessao, { tipo_evento: "DESATIVACAO", sucesso: true });
    expect(d.success).toBe(true);
    const e = await erroDe(controller.eventos(v.sessao, { tipo_evento: "CONFIRMACAO", sucesso: true }));
    expect(e.corpo).toMatchObject({ success: false, statuscode: 400, msgerro: expect.stringContaining("NSU") });
    const ev = await db.one<{ n: number }>(`select count(*)::int as n from pdv.tef_events where nsu = $1`, [nsu]);
    expect(ev!.n).toBe(1);
  });
  it("DESFAZIMENTO (reversed) em /tef/eventos também tira o pagamento da venda aberta", async () => {
    const v = await venda(227);
    const nsu = nsuNovo();
    await tef.finalizarTransacao(v.sessao, corpoFinalizar(v, nsu, 25));
    await tef.finalizarTransacao(v.sessao, corpoFinalizar(v, nsuNovo(), 5));
    await tef.eventos(v.sessao, { tipo_evento: "DESFAZIMENTO", origem: "CHECKOUT", sucesso: true, tef_nsu: nsu });
    expect(await transacaoDe(227, nsu)).toMatchObject({ status: "reversed", sale_payment_id: null });
    const lista = (await pagamentos.listar(v.sessao, v.base)).data;
    expect(lista.map((p) => p.base.Valor)).toEqual([5]);
    expect(await vrepo.vendaPorNumero(db, v.cashSessionId, v.base.n_codigocupom)).toMatchObject({ paid_total: 5 });
    // Evento sem sucesso não mexe em nada.
    const outro = nsuNovo();
    await tef.finalizarTransacao(v.sessao, corpoFinalizar(v, outro, 10));
    await tef.eventos(v.sessao, { tipo_evento: "CANCELAMENTO", origem: "ADMINISTRATIVO", sucesso: false, tef_nsu: outro });
    expect(await transacaoDe(227, outro)).toMatchObject({ status: "approved", sale_payment_id: expect.any(Number) });
  });

  it("venda fechada: cancelar-transacao registra o cancelamento, NÃO reabre nem tira o pagamento e responde 409", async () => {
    const v = await venda(228);
    const nsu = nsuNovo();
    await tef.finalizarTransacao(v.sessao, corpoFinalizar(v, nsu, 71.7));
    await db.transaction((tx) => vendas.finalizar(tx, { sessao: v.sessao, cashSessionId: v.cashSessionId, saleNumber: v.base.n_codigocupom }));

    const e = await erroDe(controller.cancelar(v.sessao, corpoCancelar(v, nsu, 71.7)));
    expect(e.status).toBe(409);
    expect(e.corpo).toMatchObject({ success: false, statuscode: 409, msgerro: expect.stringMatching(/finalizada.*Cancele a venda/s) });
    const sale = await vrepo.vendaPorNumero(db, v.cashSessionId, v.base.n_codigocupom);
    expect(sale).toMatchObject({ status: "closed", paid_total: 71.7 });
    expect((await pagamentos.listar(v.sessao, v.base)).data).toHaveLength(1);
    // O estorno no cartão aconteceu: a transação fica cancelada e o evento registrado, para conciliação.
    expect(await transacaoDe(228, nsu)).toMatchObject({ status: "cancelled", sale_payment_id: expect.any(Number) });
    const ev = await db.one<{ n: number }>(`select count(*)::int as n from pdv.tef_events where nsu = $1 and event_type = 'cancellation'`, [nsu]);
    expect(ev!.n).toBe(1);

    // Pelo administrativo (/tef/eventos) também não reabre; o evento sai marcado com a venda fechada.
    const nsu2 = nsuNovo();
    const v2 = await venda(228);
    await tef.finalizarTransacao(v2.sessao, corpoFinalizar(v2, nsu2, 71.7));
    await db.transaction((tx) => vendas.finalizar(tx, { sessao: v2.sessao, cashSessionId: v2.cashSessionId, saleNumber: v2.base.n_codigocupom }));
    const r = await tef.eventos(v2.sessao, { tipo_evento: "CANCELAMENTO", origem: "ADMINISTRATIVO", sucesso: true, tef_nsu: nsu2 });
    expect(r.success).toBe(true);
    expect((await pagamentos.listar(v2.sessao, v2.base)).data).toHaveLength(1);
    expect(await vrepo.vendaPorNumero(db, v2.cashSessionId, v2.base.n_codigocupom)).toMatchObject({ status: "closed", paid_total: 71.7 });
    const ev2 = await db.one<{ payload: { venda_fechada?: boolean } }>(`select payload from pdv.tef_events where id = $1`, [Number(r.id_evento)]);
    expect(ev2!.payload.venda_fechada).toBe(true);
  });

  it("finalizar repetido usa o valor da autorização gravada; valor diferente com o mesmo NSU → 409", async () => {
    const v = await venda(229);
    // Autorização gravada sem pagamento (acima do saldo) — o reenvio com outro valor não pode virar pagamento.
    const nsu = nsuNovo();
    expect((await erroDe(tef.finalizarTransacao(v.sessao, corpoFinalizar(v, nsu, 500)))).status).toBe(409);
    const div = await erroDe(tef.finalizarTransacao(v.sessao, corpoFinalizar(v, nsu, 10)));
    expect(div.status).toBe(409);
    expect(div.message).toMatch(/valor/i);
    expect((await pagamentos.listar(v.sessao, v.base)).data).toHaveLength(0);

    // Já ligada a um pagamento: mesmo valor é idempotente; valor diferente é recusado e nada muda.
    const nsu2 = nsuNovo();
    await tef.finalizarTransacao(v.sessao, corpoFinalizar(v, nsu2, 20));
    await tef.finalizarTransacao(v.sessao, corpoFinalizar(v, nsu2, 20));
    const e = await erroDe(controller.finalizar(v.sessao, corpoFinalizar(v, nsu2, 21)));
    expect(e.corpo).toMatchObject({ success: false, statuscode: 409, msgerro: expect.stringContaining(`NSU ${nsu2}`) });
    const lista = (await pagamentos.listar(v.sessao, v.base)).data;
    expect(lista.map((p) => p.base.Valor)).toEqual([20]);
  });
});
