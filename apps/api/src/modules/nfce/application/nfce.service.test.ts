import {
  MSG_NFCE_EMITIDA,
  nfceCancelarResposta,
  nfceEmitirRequisicao,
  nfceEmitirResposta,
  nfceImprimirResposta,
  nfceVerificarResposta,
  type NfceEmitirRequisicaoEntrada,
} from "@easypdv/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import { dbDeTeste, sessaoDeTeste } from "../../../test/db-de-teste";
import { chaveAcessoValida, desmontarChaveAcesso } from "../domain/chave-acesso";
import { VendaLeituraService } from "../../venda/application/venda-leitura.service";
import { VendaService } from "../../venda/application/venda.service";
import { EmissorFiscalSimulado } from "../infrastructure/emissor-fiscal-simulado";
import { NfceRepository } from "../infrastructure/nfce.repository";
import {
  criarVenda,
  fechar,
  impressoraDeTeste,
  LOJA_CERT_VENCIDO,
  prepararTerminal,
  vendaLeituraDeTeste,
  vendaServiceDeTeste,
} from "../test/fixtures-nfce";
import { MSG_CERTIFICADO_VENCIDO, MSG_DANFE_IMPRESSO, MSG_NFCE_CANCELADA, NfceService } from "./nfce.service";

const TERMINAL = 301;
const TERMINAL_CERT_VENCIDO = 302;
const db = dbDeTeste();
const sessao = sessaoDeTeste(TERMINAL);

function montar(opts: { agora?: () => Date; impressoraFalha?: boolean } = {}) {
  const impressora = impressoraDeTeste(opts.impressoraFalha);
  const vendas = vendaServiceDeTeste();
  const agora = opts.agora ?? (() => new Date());
  const service = new NfceService(db, new NfceRepository(), new EmissorFiscalSimulado({ agora }), impressora, vendas, vendaLeituraDeTeste(), agora);
  return { service, impressora, vendas };
}

const pedidoEmitir = (v: { cashSessionId: number; saleNumber: number }, extra: Partial<NfceEmitirRequisicaoEntrada> = {}) =>
  nfceEmitirRequisicao.parse({
    n_controlecaixa: v.cashSessionId,
    n_codigocupom: v.saleNumber,
    cod_terminal: TERMINAL,
    codigo_loja: 1,
    tipo_impressao: "nenhuma",
    fp_cupom_especial: 0,
    ...extra,
  });

const chave = (v: { cashSessionId: number; saleNumber: number }) => ({
  n_controlecaixa: v.cashSessionId,
  n_codigocupom: v.saleNumber,
  codigo_loja: 1,
  codigo_terminal: TERMINAL,
});

async function erroDe(p: Promise<unknown>): Promise<ErroDoPdv> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ErroDoPdv) return e;
    throw e;
  }
  throw new Error("era para ter falhado");
}

beforeAll(async () => {
  await prepararTerminal(db, TERMINAL);
  await prepararTerminal(db, TERMINAL_CERT_VENCIDO, LOJA_CERT_VENCIDO);
});
afterAll(() => fechar(db));

describe("NfceService.emitir", () => {
  it("finaliza a venda paga, emite a NFC-e simulada e responde o que o front lê", async () => {
    const v = await criarVenda(db, TERMINAL, {
      itens: [{ produto: "lanche", quantidade: 2 }, { produto: "refri", quantidade: 1, desconto: 0.5 }],
      pagamentos: [{ formaCodigo: 1, valor: 70, troco: 4.7 }],
    });
    const { service, impressora, vendas } = montar();
    const r = await service.emitir(pedidoEmitir(v, { documento: "123.456.789-09", nome_cliente: "JOSE TESTE", email: "jose@teste.com" }), sessao);

    expect(nfceEmitirResposta.parse(r)).toBeTruthy();
    expect(r.data).toMatchObject({ msg: MSG_NFCE_EMITIDA, tipo_impressao: "nenhuma", documento: "12345678909", n_controlecaixa: v.cashSessionId });
    // ICMS 18%: (59,80 → 10,76) + (5,50 → 0,99) = 11,75
    expect(r.data.icms_total_nota).toBe("11,75");
    expect(vendas.chamadas).toBe(1);
    expect(impressora.impressos).toHaveLength(0); // "nenhuma" não imprime

    const venda = await db.one<{ status: string }>(`select status from pdv.sales where id = $1`, [v.saleId]);
    expect(venda!.status).toBe("closed");
    const doc = await db.one<{
      number: number; series: number; status: string; access_key: string; is_simulated: boolean; environment: string;
      total_amount: number; icms_total: number; xml: string; recipient_tax_id: string; recipient_email: string;
      authorization_protocol: string; sefaz_status_code: number; print_mode: string; issued_by_operator_id: number;
    }>(`select * from pdv.nfce_documents where sale_id = $1`, [v.saleId]);
    expect(doc).toMatchObject({
      status: "authorized", is_simulated: true, environment: "homologation", series: TERMINAL, total_amount: 65.3,
      icms_total: 11.75, recipient_tax_id: "12345678909", recipient_email: "jose@teste.com", sefaz_status_code: 100, print_mode: "none",
    });
    expect(String(doc!.number)).toBe(r.data.numero_nfe);
    expect(doc!.issued_by_operator_id).not.toBeNull();
    expect(chaveAcessoValida(doc!.access_key)).toBe(true);
    expect(desmontarChaveAcesso(doc!.access_key)).toMatchObject({ cUF: 35, cnpj: "11222333000181", modelo: 65, serie: TERMINAL, numero: doc!.number });
    expect(doc!.authorization_protocol).toMatch(/^\d{15}$/);
    expect(doc!.xml).toContain("<tpAmb>2</tpAmb>");
    expect(doc!.xml).toContain("<vNF>65.30</vNF>");
    expect(doc!.xml).toContain("<vTroco>4.70</vTroco>");
  });

  it("funciona com os serviços reais do API-2 (VendaService.finalizar e obterParaFiscal)", async () => {
    const v = await criarVenda(db, TERMINAL, {
      itens: [{ produto: "lanche", quantidade: 1 }, { produto: "refri", quantidade: 2 }],
      pagamentos: [{ formaCodigo: 1, valor: 50, troco: 8.1 }],
    });
    const impressora = impressoraDeTeste();
    const service = new NfceService(db, new NfceRepository(), new EmissorFiscalSimulado(), impressora, new VendaService(), new VendaLeituraService());
    const r = await service.emitir(pedidoEmitir(v, { tipo_impressao: "completa" }), sessao);
    expect(nfceEmitirResposta.parse(r).data.msg).toBe(MSG_NFCE_EMITIDA);
    expect(r.data.icms_total_nota).toBe("7,54"); // 29,90 → 5,38 + 12,00 → 2,16
    expect((await db.one<{ status: string }>(`select status from pdv.sales where id = $1`, [v.saleId]))!.status).toBe("closed");
    expect(impressora.impressos[0].linhas.join("\n")).toContain("REFRI TESTE");
  });

  it("reenvio (timeout do front) devolve a mesma nota, sem duplicar nem reimprimir", async () => {
    const v = await criarVenda(db, TERMINAL, { itens: [{ produto: "lanche", quantidade: 1 }], pagamentos: "exato" });
    const { service, impressora } = montar();
    const a = await service.emitir(pedidoEmitir(v, { tipo_impressao: "completa" }), sessao);
    const b = await service.emitir(pedidoEmitir(v, { tipo_impressao: "completa" }), sessao);
    expect(b.data.numero_nfe).toBe(a.data.numero_nfe);
    expect(b.data.msg).toBe(MSG_NFCE_EMITIDA);
    expect(impressora.impressos).toHaveLength(1);
    const n = await db.one<{ n: number }>(`select count(*)::int as n from pdv.nfce_documents where sale_id = $1`, [v.saleId]);
    expect(n!.n).toBe(1);
  });

  it("emissões simultâneas da mesma venda geram uma nota só", async () => {
    const v = await criarVenda(db, TERMINAL, { itens: [{ produto: "refri", quantidade: 3 }], pagamentos: "exato" });
    const { service } = montar();
    const [a, b] = await Promise.all([service.emitir(pedidoEmitir(v), sessao), service.emitir(pedidoEmitir(v), sessao)]);
    expect(a.data.numero_nfe).toBe(b.data.numero_nfe);
    const n = await db.one<{ n: number }>(`select count(*)::int as n from pdv.nfce_documents where sale_id = $1`, [v.saleId]);
    expect(n!.n).toBe(1);
  });

  it("numera em sequência por série", async () => {
    const { service } = montar();
    const v1 = await criarVenda(db, TERMINAL, { itens: [{ produto: "refri", quantidade: 1 }], pagamentos: "exato" });
    const n1 = Number((await service.emitir(pedidoEmitir(v1), sessao)).data.numero_nfe);
    const v2 = await criarVenda(db, TERMINAL, { itens: [{ produto: "refri", quantidade: 1 }], pagamentos: "exato" });
    const n2 = Number((await service.emitir(pedidoEmitir(v2), sessao)).data.numero_nfe);
    expect(n2).toBe(n1 + 1);
  });

  it("imprime o DANFE na emissão completa/resumida; falha da impressora não desfaz a nota", async () => {
    const v = await criarVenda(db, TERMINAL, { itens: [{ produto: "lanche", quantidade: 1 }], pagamentos: "exato" });
    const ok = montar();
    await ok.service.emitir(pedidoEmitir(v, { tipo_impressao: "resumida" }), sessao);
    expect(ok.impressora.impressos[0].terminalCode).toBe(TERMINAL);
    expect(ok.impressora.impressos[0].linhas.join("\n")).toContain("(DANFE NFC-e resumido)");

    const v2 = await criarVenda(db, TERMINAL, { itens: [{ produto: "lanche", quantidade: 1 }], pagamentos: "exato" });
    const falha = montar({ impressoraFalha: true });
    const r = await falha.service.emitir(pedidoEmitir(v2, { tipo_impressao: "completa" }), sessao);
    expect(r.success).toBe(true);
    expect(r.data.msg).toMatch(/^NFC-e emitida com sucesso\. Não foi possível imprimir/);
  });

  it("venda sem pagamento suficiente: 409 e nada muda (venda aberta, número não consumido)", async () => {
    const v = await criarVenda(db, TERMINAL, { itens: [{ produto: "lanche", quantidade: 1 }], pagamentos: [{ formaCodigo: 1, valor: 10 }] });
    const antes = await db.one<{ n: number }>(
      `select last_number as n from pdv.nfce_number_sequences s join pdv.stores st on st.id = s.store_id where st.code = 3900 and series = $1`,
      [TERMINAL],
    );
    const e = await erroDe(montar().service.emitir(pedidoEmitir(v), sessao));
    expect(e.status).toBe(409);
    const depois = await db.one<{ n: number }>(
      `select last_number as n from pdv.nfce_number_sequences s join pdv.stores st on st.id = s.store_id where st.code = 3900 and series = $1`,
      [TERMINAL],
    );
    expect(depois!.n).toBe(antes!.n);
    expect((await db.one<{ status: string }>(`select status from pdv.sales where id = $1`, [v.saleId]))!.status).toBe("open");
  });

  it("NCM pendente bloqueia a emissão (400) e desfaz a finalização", async () => {
    const v = await criarVenda(db, TERMINAL, { itens: [{ produto: "lanche", quantidade: 1 }, { produto: "suco", quantidade: 1 }], pagamentos: "exato" });
    const e = await erroDe(montar().service.emitir(pedidoEmitir(v), sessao));
    expect(e.status).toBe(400);
    expect(e.message).toMatch(/NCM pendente/);
    expect((await db.one<{ status: string }>(`select status from pdv.sales where id = $1`, [v.saleId]))!.status).toBe("open");
  });

  it("documento inválido (400), venda inexistente (404), venda cancelada (409)", async () => {
    const v = await criarVenda(db, TERMINAL, { itens: [{ produto: "lanche", quantidade: 1 }], pagamentos: "exato" });
    const { service } = montar();
    expect((await erroDe(service.emitir(pedidoEmitir(v, { documento: "12345678900" }), sessao))).status).toBe(400);
    expect((await erroDe(service.emitir(pedidoEmitir({ cashSessionId: v.cashSessionId, saleNumber: 999 }), sessao))).status).toBe(404);
    await db.query(
      `update pdv.sales set status = 'cancelled', cancelled_at = now(), cancel_reason = 'cancelada no teste do nfce',
              cancelled_by_operator_id = operator_id where id = $1`,
      [v.saleId],
    );
    expect((await erroDe(service.emitir(pedidoEmitir(v), sessao))).status).toBe(409);
  });

  it("certificado vencido: 403", async () => {
    const v = await criarVenda(db, TERMINAL_CERT_VENCIDO, { itens: [{ produto: "lanche", quantidade: 1 }], pagamentos: "exato", loja: LOJA_CERT_VENCIDO });
    const e = await erroDe(montar().service.emitir(pedidoEmitir(v, { cod_terminal: TERMINAL_CERT_VENCIDO }), sessao));
    expect(e.status).toBe(403);
    expect(e.message).toBe(MSG_CERTIFICADO_VENCIDO);
  });
});

describe("NfceService.verificar", () => {
  it("antes da emissão: ja_emitida false; depois: os dados da nota", async () => {
    const v = await criarVenda(db, TERMINAL, { itens: [{ produto: "lanche", quantidade: 1 }], pagamentos: "exato" });
    const emitidaEm = new Date();
    const { service } = montar({ agora: () => emitidaEm });
    const antes = await service.verificar(chave(v));
    expect(nfceVerificarResposta.parse(antes).data).toEqual({ ja_emitida: false, n_controlecaixa: v.cashSessionId, n_codigocupom: v.saleNumber });

    const emitida = await service.emitir(pedidoEmitir(v), sessao);
    const depois = await montar({ agora: () => new Date(emitidaEm.getTime() + 125 * 60_000) }).service.verificar(chave(v));
    expect(nfceVerificarResposta.parse(depois).data).toMatchObject({
      ja_emitida: true,
      numero_nfce: emitida.data.numero_nfe,
      modelo: "65",
      serie: String(TERMINAL),
      total_nota: 29.9,
      cstat: "100",
      destinatario: "CONSUMIDOR NAO IDENTIFICADO",
      tempo_desde_emissao: "2 horas e 5 minutos",
      minutos_desde_emissao: 125,
    });
    expect(depois.data.chave_acesso).toHaveLength(44);
  });

  it("certificado vencido: 403; venda inexistente: 404", async () => {
    const v = await criarVenda(db, TERMINAL_CERT_VENCIDO, { itens: [{ produto: "lanche", quantidade: 1 }], pagamentos: "exato", loja: LOJA_CERT_VENCIDO });
    const { service } = montar();
    expect((await erroDe(service.verificar(chave(v)))).status).toBe(403);
    expect((await erroDe(service.verificar({ ...chave(v), n_codigocupom: 999 }))).status).toBe(404);
  });

  it("alerta quando o certificado vence em até 30 dias", async () => {
    const v = await criarVenda(db, TERMINAL, { itens: [{ produto: "lanche", quantidade: 1 }], pagamentos: "exato" });
    const { service } = montar({ agora: () => new Date("2099-12-20T15:00:00Z") }); // certificado da loja 3900 vence em 2099-12-31
    const r = await service.verificar(chave(v));
    expect(r.data.alerta_certificado).toMatch(/vence em 11 dias \(31\/12\/2099\)/);
  });
});

describe("NfceService.imprimir", () => {
  it("imprime o DANFE completo (\"nenhuma\" vinda do front também) ou resumido", async () => {
    const v = await criarVenda(db, TERMINAL, { itens: [{ produto: "lanche", quantidade: 2 }], pagamentos: "exato" });
    const { service, impressora } = montar();
    await service.emitir(pedidoEmitir(v), sessao);

    const r = await service.imprimir({ ...chave(v), tipo_impressao: "nenhuma" });
    expect(nfceImprimirResposta.parse(r).data).toMatchObject({ msg: MSG_DANFE_IMPRESSO, tipo_impressao: "completa" });
    expect(impressora.impressos[0].linhas.join("\n")).toContain("X-TESTE NFCE");
    await service.imprimir({ ...chave(v), tipo_impressao: "resumida" });
    expect(impressora.impressos[1].linhas.join("\n")).not.toContain("X-TESTE NFCE");
    const doc = await db.one<{ print_mode: string }>(`select print_mode from pdv.nfce_documents where sale_id = $1`, [v.saleId]);
    expect(doc!.print_mode).toBe("summary");
  });

  it("sem NFC-e: 404; e-mail: 400", async () => {
    const v = await criarVenda(db, TERMINAL, { itens: [{ produto: "lanche", quantidade: 1 }], pagamentos: "exato" });
    const { service } = montar();
    expect((await erroDe(service.imprimir({ ...chave(v), tipo_impressao: "completa" }))).status).toBe(404);
    expect((await erroDe(service.imprimir({ ...chave(v), tipo_impressao: "email" }))).status).toBe(400);
  });
});

describe("NfceService.cancelar", () => {
  const justificativa = "Cliente desistiu da compra no caixa";

  it("cancela dentro de 30 minutos; depois disso a venda pode emitir outra nota", async () => {
    const v = await criarVenda(db, TERMINAL, { itens: [{ produto: "lanche", quantidade: 1 }], pagamentos: "exato" });
    const t0 = new Date();
    await montar({ agora: () => t0 }).service.emitir(pedidoEmitir(v), sessao);

    const { service } = montar({ agora: () => new Date(t0.getTime() + 29 * 60_000) });
    const r = await service.cancelar({ ...chave(v), justificativa }, sessao);
    expect(nfceCancelarResposta.parse(r).data.msg).toBe(MSG_NFCE_CANCELADA);
    const doc = await db.one<{ status: string; cancel_reason: string; cancel_protocol: string; sefaz_status_code: number; cancel_xml: string; cancelled_by_operator_id: number }>(
      `select status, cancel_reason, cancel_protocol, sefaz_status_code, cancel_xml, cancelled_by_operator_id from pdv.nfce_documents where sale_id = $1`,
      [v.saleId],
    );
    expect(doc).toMatchObject({ status: "cancelled", cancel_reason: justificativa, sefaz_status_code: 135 });
    expect(doc!.cancel_protocol).toMatch(/^\d{15}$/);
    expect(doc!.cancel_xml).toContain("<tpEvento>110111</tpEvento>");
    expect(doc!.cancelled_by_operator_id).not.toBeNull();

    // já cancelada → 409; verificar volta a ja_emitida false
    expect((await erroDe(service.cancelar({ ...chave(v), justificativa }, sessao))).status).toBe(409);
    expect((await service.verificar(chave(v))).data.ja_emitida).toBe(false);
  });

  it("fora do prazo (31 min): 409 e a nota continua autorizada", async () => {
    const v = await criarVenda(db, TERMINAL, { itens: [{ produto: "lanche", quantidade: 1 }], pagamentos: "exato" });
    const t0 = new Date();
    await montar({ agora: () => t0 }).service.emitir(pedidoEmitir(v), sessao);
    const e = await erroDe(montar({ agora: () => new Date(t0.getTime() + 31 * 60_000) }).service.cancelar({ ...chave(v), justificativa }, sessao));
    expect(e.status).toBe(409);
    expect(e.message).toMatch(/Prazo de cancelamento expirado/);
    expect((await db.one<{ status: string }>(`select status from pdv.nfce_documents where sale_id = $1`, [v.saleId]))!.status).toBe("authorized");
  });

  it("justificativa curta: 400; sem nota: 404", async () => {
    const v = await criarVenda(db, TERMINAL, { itens: [{ produto: "lanche", quantidade: 1 }], pagamentos: "exato" });
    const { service } = montar();
    expect((await erroDe(service.cancelar({ ...chave(v), justificativa: "curta demais" }, sessao))).status).toBe(400);
    expect((await erroDe(service.cancelar({ ...chave(v), justificativa }, sessao))).status).toBe(404);
  });
});
