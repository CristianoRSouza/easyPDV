import {
  vendaFormaPagtoAddRequisicao,
  vendaFormaPagtoAddResposta,
  vendaFormaPagtoCreditoVerificarResposta,
  vendaFormaPagtoDeleteResposta,
  vendaFormaPagtoEditResposta,
  vendaFormaPagtoListarResposta,
  vendaFormaPagtoPrazoResposta,
  type VendaFormaPagtoAddRequisicaoEntrada,
} from "@easypdv/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import { dbDeTeste } from "../../../test/db-de-teste";
import { TotaisVendaService } from "../../venda/application/totais-venda.service";
import { VendaService } from "../../venda/application/venda.service";
import { VendaRepository } from "../../venda/infrastructure/venda.repository";
import { abrirCaixaDeTeste, liberacaoFalsa, liberarCreditoDeTeste } from "../../venda/test-util/cenario";
import { PagamentoController } from "../http/pagamento.controller";
import { PagamentoRepository } from "../infrastructure/pagamento.repository";
import { PagamentoService } from "./pagamento.service";

// Terminais 211–219 (faixa do API-2).
const db = dbDeTeste();
const vrepo = new VendaRepository();
const totais = new TotaisVendaService(vrepo);
const lib = liberacaoFalsa();
const vendas = new VendaService(db, vrepo, totais, lib);
const pagamentos = new PagamentoService(db, new PagamentoRepository(), vrepo, vendas, totais, lib);
const controller = new PagamentoController(pagamentos);

beforeAll(() => liberarCreditoDeTeste(db));
afterAll(async () => {
  await liberarCreditoDeTeste(db);
  await db.onModuleDestroy();
});

async function erroDe(p: Promise<unknown>): Promise<ErroDoPdv> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ErroDoPdv) return e;
    throw e;
  }
  throw new Error("esperava ErroDoPdv");
}

/** Venda de R$ 71,70 (X-BURGUER ×2, X-SALADA, MISTO QUENTE), com cliente opcional. */
async function venda(terminal: number, cliente?: string) {
  const c = await abrirCaixaDeTeste(db, terminal);
  const nova = await vendas.nova(c.sessao, { n_controlecaixa: c.cashSessionId });
  const base = { n_controlecaixa: c.cashSessionId, n_codigocupom: nova.n_codigocupom };
  await vendas.adicionarItem(c.sessao, { ...base, n_codigoproduto: 1001, quantidade: 2 });
  await vendas.adicionarItem(c.sessao, { ...base, n_codigoproduto: 1002, quantidade: 1 });
  await vendas.adicionarItem(c.sessao, { ...base, n_codigoproduto: 1006, quantidade: 1 });
  if (cliente) await vendas.atualizarCliente(c.sessao, { ...base, codigo_cliente: cliente });
  const add = (corpo: Omit<VendaFormaPagtoAddRequisicaoEntrada, "base"> & { base: Record<string, unknown> }) =>
    pagamentos.adicionar(
      c.sessao,
      vendaFormaPagtoAddRequisicao.parse({ ...corpo, base: { N_ControleCaixa: c.cashSessionId, N_CodigoCupom: nova.n_codigocupom, ...corpo.base } }),
    );
  const listar = () => pagamentos.listar(c.sessao, base);
  return { ...c, base, add, listar };
}

describe("PagamentoService — dinheiro + prazo e finalizar", () => {
  it("dinheiro parcial + crediário em 3 parcelas, lista por parcela e fecha a venda", async () => {
    const v = await venda(211, "1-0001");
    const din = vendaFormaPagtoAddResposta.parse(await v.add({ base: { N_Cod_FormaPagto: 1, Valor: 11.7 } }));
    expect(din).toMatchObject({ n_cod_formapagto: 1, str_descformapagto: "DINHEIRO", valor: 11.7, parcelas: 1, prazodias: 0, n_itemformapagto: 1 });
    expect(din.n_codigoareceber).toMatch(/^\d{6,}$/);

    const prazo = vendaFormaPagtoAddResposta.parse(
      await v.add({
        base: { N_Cod_FormaPagto: 9, Valor: 60 },
        parcelamento: { FoiInformado: true, Parcelas: 3, PrazoDias: 30, DataVencimento: "2030-01-31T00:00:00", ManterMesmoDiaMes: true },
      }),
    );
    expect(prazo).toMatchObject({ str_descformapagto: "CREDIARIO", parcelas: 3, datavencimento: "2030-01-31T00:00:00", n_itemformapagto: 2 });

    const lista = vendaFormaPagtoListarResposta.parse(await v.listar());
    expect(lista.data).toHaveLength(4);
    const cred = lista.data.filter((p) => p.base.N_ItemFormaPagto === 2);
    expect(cred.map((p) => [p.parcelamento.ItemParcela, p.parcelamento.StrParcela, p.base.Valor, p.parcelamento.DataVencimento])).toEqual([
      [2, "01/03", 20, "2030-01-31T00:00:00"],
      [2, "02/03", 20, "2030-02-28T00:00:00"],
      [2, "03/03", 20, "2030-03-31T00:00:00"],
    ]);
    expect(new Set(cred.map((p) => p.base.N_CodigoAReceber)).size).toBe(1);

    const fin = await vendas.finalizarRota(v.sessao, v.base);
    expect(fin).toMatchObject({ status: "closed", total_liquido: 71.7, total_pago: 71.7, troco: 0 });
    // Já fechada: não aceita mais pagamento.
    expect((await erroDe(v.add({ base: { N_Cod_FormaPagto: 1, Valor: 1 } }))).status).toBe(409);
  });

  it("troco só em dinheiro; venda paga recusa novo lançamento; forma sem troco não passa do saldo", async () => {
    const v = await venda(212);
    expect((await erroDe(v.add({ base: { N_Cod_FormaPagto: 104, Valor: 80 } }))).message).toMatch(/não permite troco/);
    await v.add({ base: { N_Cod_FormaPagto: 104, Valor: 20 } });
    await v.add({ base: { N_Cod_FormaPagto: 1, Valor: 100 } });
    const sale = await vrepo.vendaPorNumero(db, v.cashSessionId, v.base.n_codigocupom);
    expect(sale).toMatchObject({ paid_total: 120, change_total: 48.3, net_total: 71.7 });
    expect((await erroDe(v.add({ base: { N_Cod_FormaPagto: 1, Valor: 5 } }))).status).toBe(409);
    // Com pagamentos, um item a mais redistribui o troco.
    await vendas.adicionarItem(v.sessao, { ...v.base, n_codigoproduto: 1006, quantidade: 1 });
    expect(await vrepo.vendaPorNumero(db, v.cashSessionId, v.base.n_codigocupom)).toMatchObject({ change_total: 36.3, net_total: 83.7 });
  });
});

describe("PagamentoService — crédito, cartão POS, cheque", () => {
  it("crédito: verificar e liberação 26 no add; consumidor final é recusado em forma a prazo", async () => {
    const consumidor = await venda(213);
    expect((await erroDe(consumidor.add({ base: { N_Cod_FormaPagto: 9, Valor: 10 } }))).message).toMatch(/cliente identificado/);

    const v = await venda(214, "1-0004"); // crédito bloqueado
    const r = vendaFormaPagtoCreditoVerificarResposta.parse(
      await pagamentos.verificarCredito(v.sessao, {
        str_codigocliente: "1-0004",
        n_cod_forma_pagto: 9,
        valor_validar: 50,
        credito_abreviado: false,
        ...v.base,
        n_controleorcamento: 0,
        n_codigoorcamento: 0,
        qtdade_parcelas_forma_pagto: 1,
        valor_total_compra: 71.7,
        foi_digitado_senha_liberacao_credito: false,
        foi_digitado_senha_liberacao_credito_fp: false,
      }),
    );
    expect(r.data).toMatchObject({ autorizado: false, precisa_confirmacao: true, codigo_credito: 2 });

    const antes = lib.chamadas.length;
    await v.add({ base: { N_Cod_FormaPagto: 9, Valor: 50 }, parcelamento: { FoiInformado: true, Parcelas: 1, PrazoDias: 30 }, id_liberacao: 12 });
    expect(lib.chamadas.slice(antes)).toEqual([expect.objectContaining({ codigoOperacao: 26, idLiberacao: 12 })]);

    const pix = await pagamentos.verificarCredito(v.sessao, {
      str_codigocliente: "1-0004",
      n_cod_forma_pagto: 104,
      valor_validar: 5,
      credito_abreviado: false,
      ...v.base,
      n_controleorcamento: 0,
      n_codigoorcamento: 0,
      qtdade_parcelas_forma_pagto: 1,
      valor_total_compra: 71.7,
      foi_digitado_senha_liberacao_credito: false,
      foi_digitado_senha_liberacao_credito_fp: false,
    });
    expect(pix.data.autorizado).toBe(true);
  });

  it("cartão POS (601) grava como forma 6 com adquirente, bandeira, plano e DCP", async () => {
    const v = await venda(215);
    const r = await v.add({
      base: { N_Cod_FormaPagto: 601, Valor: 71.7 },
      parcelamento: { Parcelas: 3 },
      tef: { FoiInformado: true, TefPos: "1", Autorizacao: "A1B2C3", NSU: "000123", IDAdquirente: "1", CodigoDCP: 3, CodigoOpCartao: 1 },
    });
    expect(r).toMatchObject({ n_cod_formapagto: 6, str_descformapagto: "CARTAO", parcelas: 3 });
    const [linha] = (await v.listar()).data;
    expect(linha.tef).toMatchObject({
      NSU: "000123",
      Autorizacao: "A1B2C3",
      IDAdquirente: "1",
      CodigoDCP: 3,
      DescricaoDCP: "CRÉDITO PARCELADO LOJA",
      OperadoraCartao: "VISA",
      Adquirente: "STONE",
      TefVinculado: "",
    });
    const tpag = await db.one<{ nfce_payment_type_code: string; card_plan_id: number | null }>(
      `select sp.nfce_payment_type_code, c.card_plan_id from pdv.sale_payments sp join pdv.sale_payment_cards c on c.sale_payment_id = sp.id
        join pdv.sales s on s.id = sp.sale_id
        where s.cash_session_id = $1 and s.number = $2
        order by sp.id desc limit 1`,
      // Filtra pela venda deste teste: `max(id)` da tabela inteira pegava o pagamento de outro
      // arquivo de teste rodando em paralelo no mesmo banco.
      [v.base.n_controlecaixa, v.base.n_codigocupom],
    );
    expect(tpag!.nfce_payment_type_code).toBe("03");
    expect(tpag!.card_plan_id).not.toBeNull();
    expect((await erroDe(v.add({ base: { N_Cod_FormaPagto: 602, Valor: 1 } }))).status).toBe(400);
  });

  it("cheque com conta nova do cliente (INSERT)", async () => {
    const v = await venda(216, "1-0002");
    await v.add({
      base: { N_Cod_FormaPagto: 2, Valor: 71.7 },
      parcelamento: { FoiInformado: true, Parcelas: 2, PrazoDias: 30 },
      banco: { CodigoBanco: "341", Agencia: "1234", Digito: "5" },
      cheque: { Conta: "998877", NumeroCheque: "000101", C1: "1", C2: "2", C3: "3", Comp: "018", StatusConta: "INSERT" },
    });
    const lista = (await v.listar()).data;
    expect(lista).toHaveLength(2);
    expect(lista[0].banco).toMatchObject({ CodigoBanco: "341", Agencia: "1234", Conta: "998877", NomeBanco: expect.any(String) });
    expect(lista[0].banco.CodigoConta).toMatch(/^CH\d+/);
    expect(lista[0].cheque).toEqual({ CodigoClienteDonoCH: "1-0002", ClienteDonoCH: "ANA PAULA SOUZA" });
    expect((await erroDe(v.add({ base: { N_Cod_FormaPagto: 2, Valor: 1 }, banco: { CodigoBanco: "341" } }))).message).toMatch(/saldo|incompletos|restante|paga/);
  });
});

describe("PagamentoService — editar, excluir, delivery, prazo", () => {
  it("edita boleto parcelado (redistribui e desloca) e exclui o lançamento", async () => {
    const v = await venda(217, "2-0001");
    const b = await v.add({
      base: { N_Cod_FormaPagto: 12, Valor: 40 },
      parcelamento: { FoiInformado: true, Parcelas: 2, PrazoDias: 28, DataVencimento: "2030-05-10" },
    });
    const e = vendaFormaPagtoEditResposta.parse(
      await pagamentos.editar(v.sessao, {
        N_ControleCaixa: v.cashSessionId,
        N_CodigoCupom: v.base.n_codigocupom,
        N_ItemFormaPagto: b.n_itemformapagto,
        N_CodigoAReceber: b.n_codigoareceber,
        Valor: 50.01,
        DataVencimento: "2030-05-20T15:00:00.000Z",
        NumeroDocumento: "DOC-1",
        CodContaBancaria: 2,
      }),
    );
    expect(e).toMatchObject({ valor: 50.01, datavencimento: "2030-05-20T00:00:00", codcontabancaria: 2 });
    const lista = (await v.listar()).data;
    expect(lista.map((p) => [p.base.Valor, p.parcelamento.DataVencimento, p.parcelamento.NumeroDocumento])).toEqual([
      [25.01, "2030-05-20T00:00:00", "DOC-1"],
      [25, "2030-06-17T00:00:00", ""],
    ]);
    expect(lista[0].banco).toMatchObject({ CodContaBancaria: 2, CodigoBanco: "001" });

    // Dinheiro não edita; acima do saldo não passa.
    const d = await v.add({ base: { N_Cod_FormaPagto: 1, Valor: 1 } });
    const editarDinheiro = { N_ControleCaixa: v.cashSessionId, N_CodigoCupom: v.base.n_codigocupom, N_ItemFormaPagto: d.n_itemformapagto, N_CodigoAReceber: d.n_codigoareceber, Valor: 2, DataVencimento: "2030-01-01", NumeroDocumento: "" };
    expect((await erroDe(pagamentos.editar(v.sessao, editarDinheiro))).status).toBe(400);
    expect(
      (await erroDe(pagamentos.editar(v.sessao, { ...editarDinheiro, N_ItemFormaPagto: b.n_itemformapagto, N_CodigoAReceber: b.n_codigoareceber, Valor: 90 }))).message,
    ).toMatch(/não permite troco/);

    const del = vendaFormaPagtoDeleteResposta.parse(
      await pagamentos.excluir(v.sessao, { ...v.base, n_cod_formapagto: 12, n_itemformapagto: b.n_itemformapagto, n_codigoareceber: b.n_codigoareceber }),
    );
    expect(del).toMatchObject({ operacao: "EXCLUSAO", n_cod_formapagto: 12 });
    expect((await v.listar()).data).toHaveLength(1);
    expect((await erroDe(pagamentos.excluir(v.sessao, { ...v.base, n_cod_formapagto: 12, n_itemformapagto: b.n_itemformapagto, n_codigoareceber: "x" }))).status).toBe(404);
  });

  it("delivery cria cliente e endereço, troca o cliente, soma a taxa; excluir tira o frete", async () => {
    const v = await venda(218);
    const r = await v.add({
      base: { N_Cod_FormaPagto: 103, Valor: 71.7 },
      delivery: {
        FoiInformado: true,
        StatusCliente: "INSERT",
        NomeCliente: "Cliente Delivery Teste",
        Telefone: "(11) 98888-1234",
        Endereco: "Rua das Flores",
        NumeroEndereco: "10",
        Bairro: "Centro",
        CodigoCidade: "3550308",
        TaxaEntrega: 7,
        ValorPago: 100,
        ValorParaTroco: 21.3,
        FormaPagtoTexto: "DINHEIRO",
        CodigoMotoboy: 1,
        Observacao: "Portão azul",
      },
    });
    expect(r.valor).toBe(78.7);
    const sale = await vrepo.vendaPorNumero(db, v.cashSessionId, v.base.n_codigocupom);
    expect(sale).toMatchObject({ freight_total: 7, net_total: 78.7, paid_total: 78.7 });
    const [linha] = (await v.listar()).data;
    expect(linha.delivery).toMatchObject({
      FormaPagtoTexto: "DINHEIRO",
      ValorEntrega: 7,
      TotalFrete: 7,
      NomeMotoboy: "RODRIGO ALVES",
      Observacao: "Portão azul",
      Cliente: { NomeCliente: "CLIENTE DELIVERY TESTE", Cidade: expect.stringContaining("PAULO"), Estado: "SP", Numero: "10" },
    });
    await pagamentos.excluir(v.sessao, { ...v.base, n_cod_formapagto: 103, n_itemformapagto: r.n_itemformapagto, n_codigoareceber: r.n_codigoareceber });
    expect(await vrepo.vendaPorNumero(db, v.cashSessionId, v.base.n_codigocupom)).toMatchObject({ freight_total: 0, net_total: 71.7, paid_total: 0 });
  });

  it("prazo padrão: do cliente, ou travado no cadastro da forma", async () => {
    const r = vendaFormaPagtoPrazoResposta.parse(
      await pagamentos.prazo({ n_cod_forma_pagto: 9, parcela: 1, ultimo_prazo: 0, prazo_base: 0, valor_entrada: 0, str_codigocliente: "1-0002", n_codigodetalhespagto: 0 }),
    );
    expect(r.data).toMatchObject({ prazo: 30, qtde_parcelas: 2, ativa_forma_cad: false });
    expect(r.data.data_hoje).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
    const t = await pagamentos.prazo({ n_cod_forma_pagto: 13, parcela: 1, ultimo_prazo: 0, prazo_base: 0, valor_entrada: 0, str_codigocliente: "1-0002", n_codigodetalhespagto: 0 });
    expect(t.data).toMatchObject({ prazo: 30, qtde_parcelas: 1, ativa_forma_cad: true });
    expect((await erroDe(pagamentos.prazo({ n_cod_forma_pagto: 555, parcela: 1, ultimo_prazo: 0, prazo_base: 0, valor_entrada: 0, str_codigocliente: "9-9999", n_codigodetalhespagto: 0 }))).status).toBe(404);
  });

  it("editar fiado para cima do limite exige a liberação 26 (como o add); o valor antigo do próprio lançamento não conta em uso", async () => {
    // Cliente próprio do teste, limite R$ 20, para não depender do crédito dos clientes do seed.
    await db.query(
      `insert into pdv.customers (code, legal_name, credit_limit, credit_status, status)
       values ('8-0220', 'CLIENTE TESTE LIMITE', 20, 'released', 'active')
       on conflict (code) do update set credit_limit = 20, credit_status = 'released', status = 'active'`,
    );
    const v = await venda(220, "8-0220");
    const f = await v.add({ base: { N_Cod_FormaPagto: 9, Valor: 1 }, parcelamento: { FoiInformado: true, Parcelas: 1, PrazoDias: 30 } });
    const corpo = {
      N_ControleCaixa: v.cashSessionId,
      N_CodigoCupom: v.base.n_codigocupom,
      N_ItemFormaPagto: f.n_itemformapagto,
      N_CodigoAReceber: f.n_codigoareceber,
      DataVencimento: "2030-01-31",
      NumeroDocumento: "",
    };

    // R$ 1 → R$ 20: cabe no limite (o R$ 1 do próprio lançamento não conta duas vezes) — sem liberação.
    let antes = lib.chamadas.length;
    await pagamentos.editar(v.sessao, { ...corpo, Valor: 20 });
    expect(lib.chamadas.length).toBe(antes);

    // Liberação real: sem id_liberacao e sem nível → 403, e nada muda.
    const exige = {
      async registrarUso(tx: Parameters<typeof lib.registrarUso>[0], p: Parameters<typeof lib.registrarUso>[1]) {
        if (p.idLiberacao == null) throw new ErroDoPdv("Operação exige liberação por senha.", 403);
        return lib.registrarUso(tx, p);
      },
    };
    const comSupervisor = new PagamentoService(db, new PagamentoRepository(), vrepo, vendas, totais, exige);
    const e = await erroDe(comSupervisor.editar(v.sessao, { ...corpo, Valor: 50 }));
    expect(e.status).toBe(403);
    expect((await v.listar()).data[0].base.Valor).toBe(20);

    // Com id_liberacao: registra o uso da operação 26 na venda e grava.
    antes = lib.chamadas.length;
    const ok = vendaFormaPagtoEditResposta.parse(await comSupervisor.editar(v.sessao, { ...corpo, Valor: 50, id_liberacao: "77" }));
    expect(ok.valor).toBe(50);
    expect(lib.chamadas.slice(antes)).toEqual([expect.objectContaining({ codigoOperacao: 26, idLiberacao: 77, saleId: expect.any(Number) })]);
  });

  it("controller: erros na família C; GET aceita query em string", async () => {
    const v = await venda(219);
    const e = await erroDe(controller.adicionar(v.sessao, { base: { N_ControleCaixa: v.cashSessionId } }));
    expect(e.corpo).toMatchObject({ success: false, statuscode: 400, msgerro: expect.any(String) });
    expect(e.corpo).not.toHaveProperty("msgErro");
    const l = await controller.listar(v.sessao, { n_controlecaixa: String(v.cashSessionId), n_codigocupom: String(v.base.n_codigocupom) });
    expect(l).toEqual({ success: true, statuscode: 200, msgerro: "", data: [] });
    const nf = await erroDe(controller.listar(v.sessao, { n_controlecaixa: String(v.cashSessionId), n_codigocupom: "999" }));
    expect(nf.corpo).toEqual({ success: false, statuscode: 404, msgerro: "Venda não encontrada." });
  });
});
