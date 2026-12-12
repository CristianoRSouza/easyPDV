import {
  nfceCorrigirNcmErro,
  nfceCorrigirNcmRequisicao,
  nfceCorrigirNcmResposta,
  nfceValidarNcmCadastroResposta,
  nfceValidarNcmErro,
  nfceValidarNcmResposta,
} from "@easypdv/shared";
import { afterAll, describe, expect, it } from "vitest";
import { dbDeTeste } from "../../../test/db-de-teste";
import { NfceRepository } from "../infrastructure/nfce.repository";
import { criarVenda, fechar, PRODUTOS_TESTE } from "../test/fixtures-nfce";
import { ErroCorrigirNcm, ErroValidarNcm, NcmService } from "./ncm.service";

const TERMINAL = 303;
const db = dbDeTeste();
const service = new NcmService(db, new NfceRepository(), () => new Date("2026-12-10T15:00:00Z"));
const { sucoCorrigir, molhoCorrigir } = PRODUTOS_TESTE;

afterAll(() => fechar(db));

const chave = (v: { cashSessionId: number; saleNumber: number }) => ({
  n_controlecaixa: v.cashSessionId,
  n_codigocupom: v.saleNumber,
  codigo_loja: 1,
  codigo_terminal: TERMINAL,
  n_controleorcamento: 0,
  n_codigoorcamento: 0,
});

async function vendaComPendencias() {
  return criarVenda(db, TERMINAL, {
    itens: [
      { produto: "lanche", quantidade: 1 },
      { produto: "sucoCorrigir", quantidade: 2 },
      { produto: "molhoCorrigir", quantidade: 1 },
    ],
    pagamentos: "exato",
  });
}

describe("NcmService.validarVenda", () => {
  it("lista os itens com NCM extinto ou vazio, no formato do ValidarNCMDialog", async () => {
    const v = await vendaComPendencias();
    const r = await service.validarVenda(chave(v));
    expect(nfceValidarNcmResposta.parse(r)).toBeTruthy();
    expect(r.data).toMatchObject({ tem_pendencias: true, total_itens_pendentes: 2, n_controlecaixa: v.cashSessionId });
    expect(r.data.itens).toEqual([
      expect.objectContaining({ n_codigoproduto: sucoCorrigir.code, str_codigoproduto: String(sucoCorrigir.code), str_ncm: "22029000", n_totalitem: 25.8, n_itemproduto: 2, n_codigocupom: v.saleNumber }),
      expect.objectContaining({ n_codigoproduto: molhoCorrigir.code, str_ncm: "", n_totalitem: 3, n_itemproduto: 3 }),
    ]);
  });

  it("sem pendências: tem_pendencias false", async () => {
    const v = await criarVenda(db, TERMINAL, { itens: [{ produto: "lanche", quantidade: 1 }], pagamentos: "exato" });
    const r = await service.validarVenda(chave(v));
    expect(r.data).toMatchObject({ tem_pendencias: false, total_itens_pendentes: 0, itens: [] });
  });

  it("venda inexistente: 404 COM data (o front lê data.tem_pendencias)", async () => {
    const v = await criarVenda(db, TERMINAL, { itens: [{ produto: "lanche", quantidade: 1 }], pagamentos: "exato" });
    const e = await service.validarVenda({ ...chave(v), n_codigocupom: 999 }).catch((x) => x);
    expect(e).toBeInstanceOf(ErroValidarNcm);
    expect(e.status).toBe(404);
    expect(nfceValidarNcmErro.parse(e.corpo).data.tem_pendencias).toBe(false);
  });
});

describe("NcmService.validarCadastro", () => {
  it("extinto, vigente e inexistente", async () => {
    const extinto = await service.validarCadastro("22029000");
    expect(nfceValidarNcmCadastroResposta.parse(extinto).data).toEqual({
      ncm_informado: "22029000",
      ncm_formatado: "2202.90.00",
      existe_no_cadastro: true,
      ativo: false,
      vigencia_fim: "2016-12-31",
      mensagem: "NCM 2202.90.00 fora de vigência desde 31/12/2016.",
    });
    const vigente = await service.validarCadastro("22029900");
    expect(vigente.data).toMatchObject({ existe_no_cadastro: true, ativo: true, vigencia_fim: null });
    const nada = await service.validarCadastro("99999999");
    expect(nada.data).toMatchObject({ existe_no_cadastro: false, ativo: false, mensagem: expect.stringMatching(/não encontrado/) });
  });
});

describe("NcmService.corrigir", () => {
  // Desde a migração 0005 o cadastro do produto vem de public (mantido pelo ERP): a correção vale
  // SÓ para o item da venda (snapshot). O cadastro em public.product_fiscal não muda.
  const ncmDoCadastro = async (code: number) =>
    (await db.one<{ ncm: string | null }>(
      `select f.ncm from public.products p left join public.product_fiscal f on f.product_id = p.id where p.legacy_code = $1`,
      [code],
    ))!.ncm;

  it("corrige só o item da venda (não o cadastro); erros por item não impedem os outros", async () => {
    const v = await vendaComPendencias();
    const req = nfceCorrigirNcmRequisicao.parse({
      itens: [
        { n_codigoproduto: sucoCorrigir.code, ncm: "2202.99.00", n_controlecaixa: v.cashSessionId, n_codigocupom: v.saleNumber, n_itemproduto: 2 },
        { n_codigoproduto: molhoCorrigir.code, ncm: "22029000", n_controlecaixa: v.cashSessionId, n_codigocupom: v.saleNumber, n_itemproduto: 3 },
        { n_codigoproduto: molhoCorrigir.code, ncm: "21069090", n_controlecaixa: v.cashSessionId, n_codigocupom: v.saleNumber, n_itemproduto: 2 },
      ],
    });
    const r = await service.corrigir(req);
    expect(nfceCorrigirNcmResposta.parse(r).data).toEqual({
      itens_recebidos: 3,
      itens_atualizados: 1,
      itens_com_erro: 2,
      erros: [
        { index: 1, n_codigoproduto: molhoCorrigir.code, erro: "NCM 2202.90.00 fora de vigência desde 31/12/2016." },
        { index: 2, n_codigoproduto: molhoCorrigir.code, erro: "Item 2 da venda não é deste produto." },
      ],
    });
    expect(r.msgErro).toMatch(/corrija o cadastro do produto no ERP/i);
    const item = await db.one<{ ncm: string }>(`select ncm from pdv.sale_items where sale_id = $1 and line_number = 2`, [v.saleId]);
    expect(item!.ncm).toBe("22029900");
    // Cadastro intacto (o ERP/Sync é o dono).
    expect(await ncmDoCadastro(sucoCorrigir.code)).toBe("22029000");
    expect(await ncmDoCadastro(molhoCorrigir.code)).toBeNull();

    const depois = await service.validarVenda(chave(v));
    expect(depois.data.total_itens_pendentes).toBe(1);

    // A próxima venda do mesmo produto continua com o NCM do cadastro (pendente de novo).
    const outra = await vendaComPendencias();
    expect((await service.validarVenda(chave(outra))).data.total_itens_pendentes).toBe(2);
  });

  it("nenhum item corrigido: erro 400 com o detalhe em data", async () => {
    const v = await vendaComPendencias();
    const e = await service
      .corrigir(nfceCorrigirNcmRequisicao.parse({ itens: [{ n_codigoproduto: 3999999, ncm: "21069090", n_controlecaixa: v.cashSessionId, n_codigocupom: v.saleNumber, n_itemproduto: 1 }] }))
      .catch((x) => x);
    expect(e).toBeInstanceOf(ErroCorrigirNcm);
    expect(e.status).toBe(400);
    const corpo = nfceCorrigirNcmErro.parse(e.corpo);
    expect(corpo.data).toMatchObject({ itens_atualizados: 0, itens_com_erro: 1, erros: [{ erro: "Item 1 da venda não é deste produto." }] });
  });

  it("venda com NFC-e autorizada não aceita correção no item", async () => {
    const v = await vendaComPendencias();
    await db.query(
      `insert into pdv.nfce_documents (sale_id, store_id, terminal_id, series, number, access_key, status, environment,
                                       authorized_at, authorization_protocol, total_amount)
       select s.id, t.store_id, t.id, 999, 900000000 + s.id, lpad((s.id)::text, 44, '9'), 'authorized', 'homologation', now(), 'TESTE', 0
         from pdv.sales s join pdv.cash_sessions cs on cs.id = s.cash_session_id join pdv.terminals t on t.id = cs.terminal_id
        where s.id = $1`,
      [v.saleId],
    );
    const e = await service
      .corrigir(nfceCorrigirNcmRequisicao.parse({ itens: [{ n_codigoproduto: sucoCorrigir.code, ncm: "22029900", n_controlecaixa: v.cashSessionId, n_codigocupom: v.saleNumber, n_itemproduto: 2 }] }))
      .catch((x) => x);
    expect(e).toBeInstanceOf(ErroCorrigirNcm);
    expect(e.data.erros[0].erro).toMatch(/já tem NFC-e emitida/);
  });

  it("sem venda (orçamento 0): não corrige cadastro — orienta corrigir no ERP", async () => {
    const e = await service
      .corrigir(
        nfceCorrigirNcmRequisicao.parse({ itens: [{ n_codigoproduto: molhoCorrigir.code, ncm: "21069090", n_controlecaixa: 0, n_codigocupom: 0, n_itemproduto: 0 }] }),
      )
      .catch((x) => x);
    expect(e).toBeInstanceOf(ErroCorrigirNcm);
    expect(e.status).toBe(400);
    expect(e.data.erros[0].erro).toMatch(/ERP/);
    expect(await ncmDoCadastro(molhoCorrigir.code)).toBeNull();
  });
});
