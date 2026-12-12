/**
 * Dados de teste do módulo NFC-e no `easypdv_test`. Tudo na faixa do API-3: lojas 3900/3901,
 * terminais 300–399 e produtos 39001–39099. O que é de outros módulos (caixa, venda, pagamento)
 * entra por SQL direto, sem passar pelos serviços deles.
 *
 * Desde a migração 0005 os produtos e o emitente vêm de `public`: os produtos 39001–39006 e o
 * emitente ativo estão em `db/test-support/public-test-data.sql` (aplicado pelo `npm run db:test`).
 * As lojas 3900/3901 de `pdv.stores` seguem como âncora (terminal, certificado, numeração).
 */
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import type { DbService, Sql } from "../../../db/db.service";
import type { VendaLeituraService, VendaParaFiscal } from "../../venda/application/venda-leitura.service";
import type { VendaService } from "../../venda/application/venda.service";

export const LOJA_TESTE = 3900;
/** Loja com certificado vencido. */
export const LOJA_CERT_VENCIDO = 3901;

export const PRODUTOS_TESTE = {
  lanche: { code: 39001, name: "X-TESTE NFCE", price: 29.9, ncm: "21069090" as string | null, cfop: "5102" },
  suco: { code: 39002, name: "SUCO TESTE NCM EXTINTO", price: 12.9, ncm: "22029000" as string | null, cfop: "5102" },
  molho: { code: 39003, name: "MOLHO TESTE SEM NCM", price: 3, ncm: null as string | null, cfop: "5102" },
  refri: { code: 39004, name: "REFRI TESTE", price: 6, ncm: "22021000" as string | null, cfop: "5405" },
  // Só para os testes de correção de NCM (ncm.service.test.ts), que os restauram antes de cada teste.
  sucoCorrigir: { code: 39005, name: "SUCO TESTE CORRIGIR NCM", price: 12.9, ncm: "22029000" as string | null, cfop: "5102" },
  molhoCorrigir: { code: 39006, name: "MOLHO TESTE CORRIGIR NCM", price: 3, ncm: null as string | null, cfop: "5102" },
} as const;
export type ProdutoTeste = keyof typeof PRODUTOS_TESTE;

async function garantirLoja(db: Sql, code: number, validadeCert: string): Promise<number> {
  const loja = await db.one<{ id: number }>(
    `insert into pdv.stores (code, legal_name, trade_name, tax_id, state_registration, street, street_number, district,
                             city_code, zip_code, is_local, nfce_environment)
     values ($1, $2, 'TESTE NFCE', '11222333000181', '110042490114', 'RUA TESTE', '300', 'CENTRO',
             3550308, '01310100', false, 'homologation')
     on conflict (code) do update set legal_name = excluded.legal_name
     returning id`,
    [code, `LOJA TESTE NFCE ${code}`],
  );
  await db.query(
    `insert into pdv.store_certificates (store_id, subject, serial_number, valid_from, valid_until, is_active, is_simulated)
     select $1, 'CN=TESTE NFCE', $3, '2020-01-01', $2::date, true, true
     on conflict (store_id) where is_active do nothing`,
    [loja!.id, validadeCert, `TESTE-${code}`],
  );
  await db.query(`update pdv.store_certificates set valid_until = $2::date where store_id = $1 and is_active`, [loja!.id, validadeCert]);
  return loja!.id;
}

/** Loja (âncora + certificado) e o terminal `codigo` (série = código). Os produtos já estão em public. */
export async function prepararTerminal(db: Sql, codigo: number, loja = LOJA_TESTE): Promise<{ terminalId: number; storeId: number }> {
  if (codigo < 300 || codigo > 399) throw new Error("Terminais de teste do NFC-e ficam na faixa 300–399.");
  const storeId = await garantirLoja(db, loja, loja === LOJA_CERT_VENCIDO ? "2021-01-01" : "2099-12-31");
  const t = await db.one<{ id: number }>(
    `insert into pdv.terminals (store_id, code, name, nfce_series)
     values ($1, $2, $3, $2)
     on conflict (code) do update set store_id = excluded.store_id, nfce_series = excluded.nfce_series
     returning id`,
    [storeId, codigo, `TESTE NFCE ${codigo}`],
  );
  return { terminalId: t!.id, storeId };
}

export interface VendaDeTeste {
  cashSessionId: number;
  saleNumber: number;
  saleId: number;
  terminalCode: number;
}

/**
 * Abre um caixa novo no terminal (encerra o anterior) e cria uma venda aberta com os itens e
 * pagamentos dados. Valores em reais. `pago: "exato"` paga o total em dinheiro.
 */
export async function criarVenda(
  db: Sql,
  terminalCode: number,
  p: {
    itens: Array<{ produto: ProdutoTeste; quantidade: number; desconto?: number }>;
    pagamentos?: Array<{ formaCodigo: number; valor: number; troco?: number }> | "exato";
    loja?: number;
  },
): Promise<VendaDeTeste> {
  const { terminalId } = await prepararTerminal(db, terminalCode, p.loja);
  await db.query(
    `update pdv.cash_sessions set status = 'closed', closed_at = now(), closing_amount = 0
      where terminal_id = $1 and status = 'open'`,
    [terminalId],
  );
  const cs = await db.one<{ id: number }>(
    `insert into pdv.cash_sessions (terminal_id, operator_id) values ($1, (select id from pdv.operators where code = 1)) returning id`,
    [terminalId],
  );
  const num = await db.one<{ n: number }>(
    `update pdv.cash_sessions set last_sale_number = last_sale_number + 1 where id = $1 returning last_sale_number as n`,
    [cs!.id],
  );

  const linhas = p.itens.map((it) => {
    const prod = PRODUTOS_TESTE[it.produto];
    const bruto = Math.round(prod.price * it.quantidade * 100);
    const desc = Math.round((it.desconto ?? 0) * 100);
    return { prod, quantidade: it.quantidade, bruto, desc, liquido: bruto - desc };
  });
  const bruto = linhas.reduce((a, l) => a + l.bruto, 0);
  const desconto = linhas.reduce((a, l) => a + l.desc, 0);
  const liquido = bruto - desconto;
  const pagamentos = p.pagamentos === "exato" ? [{ formaCodigo: 1, valor: liquido / 100, troco: 0 }] : (p.pagamentos ?? []);
  const pago = pagamentos.reduce((a, x) => a + Math.round(x.valor * 100), 0);
  const troco = pagamentos.reduce((a, x) => a + Math.round((x.troco ?? 0) * 100), 0);

  const venda = await db.one<{ id: number }>(
    `insert into pdv.sales (cash_session_id, number, operator_id, seller_id, customer_id, gross_total, net_total,
                            paid_total, change_total, items_count, goods_quantity, adjustment_amount)
     values ($1, $2, (select id from pdv.operators where code = 1), (select id from pdv.operators where code = 1),
             (select id from pdv.customers where is_final_consumer), $3, $4, $5, $6, $7, $8, $9)
     returning id`,
    [cs!.id, num!.n, bruto / 100, liquido / 100, pago / 100, troco / 100, linhas.length,
     linhas.reduce((a, l) => a + l.quantidade, 0), -desconto / 100],
  );
  for (const [i, l] of linhas.entries()) {
    await db.query(
      `insert into pdv.sale_items (sale_id, line_number, product_public_id, product_catalog_code, product_code, description,
                                   unit_symbol, ncm, cfop, quantity, unit_price_gross, unit_price_net, total_gross,
                                   discount_amount, total_net)
       values ($1, $2, (select public_id from pdv.catalog_products where code = $3), $3, $11, $4, 'UN', $5, $12, $6, $7, $7,
               $8, $9, $10)`,
      [venda!.id, i + 1, l.prod.code, l.prod.name, l.prod.ncm, l.quantidade, l.prod.price, l.bruto / 100, l.desc / 100,
       l.liquido / 100, String(l.prod.code), l.prod.cfop],
    );
  }
  for (const [i, pg] of pagamentos.entries()) {
    await db.query(
      `insert into pdv.sale_payments (sale_id, line_number, payment_method_id, amount, change_amount, operator_id)
       values ($1, $2, (select id from pdv.payment_methods where code = $3), $4, $5, (select id from pdv.operators where code = 1))`,
      [venda!.id, i + 1, pg.formaCodigo, pg.valor, pg.troco ?? 0],
    );
  }
  return { cashSessionId: cs!.id, saleNumber: num!.n, saleId: venda!.id, terminalCode };
}

// ---------------------------------------------------------------------------------------------
// Dublês dos serviços do API-2 (contrato em docs/api-convencoes.md), lendo/gravando por SQL.

export function vendaServiceDeTeste(): VendaService & { chamadas: number } {
  const dublê = {
    chamadas: 0,
    async finalizar(tx: Sql, p: { cashSessionId: number; saleNumber: number }) {
      dublê.chamadas++;
      const s = await tx.one<{ id: number; status: string; net_total: number; paid_total: number; change_total: number }>(
        `select id, status, net_total, paid_total, change_total from pdv.sales
          where cash_session_id = $1 and number = $2 for update`,
        [p.cashSessionId, p.saleNumber],
      );
      if (!s) throw new ErroDoPdv("Venda não encontrada.", 404, { success: false, statuscode: 404, msgerro: "Venda não encontrada." });
      const r = {
        saleId: s.id,
        status: "closed" as const,
        totalLiquidoCentavos: Math.round(s.net_total * 100),
        totalPagoCentavos: Math.round(s.paid_total * 100),
        trocoCentavos: Math.round(s.change_total * 100),
      };
      if (s.status === "closed") return { ...r, jaEstavaFechada: true };
      if (r.totalPagoCentavos - r.trocoCentavos < r.totalLiquidoCentavos) {
        const msg = "Pagamentos não cobrem o total da venda.";
        throw new ErroDoPdv(msg, 409, { success: false, statuscode: 409, msgerro: msg });
      }
      await tx.query(`update pdv.sales set status = 'closed', closed_at = now() where id = $1`, [s.id]);
      return { ...r, jaEstavaFechada: false };
    },
  };
  return dublê as unknown as VendaService & { chamadas: number };
}

export function vendaLeituraDeTeste(): VendaLeituraService {
  return {
    async obterParaFiscal(tx: Sql, cashSessionId: number, saleNumber: number): Promise<VendaParaFiscal | null> {
      const s = await tx.one<{
        id: number; status: string; store_id: number; terminal_code: number; operator_code: number;
        gross_total: number; net_total: number; paid_total: number; change_total: number; freight_total: number;
      }>(
        `select s.id, s.status, t.store_id, t.code as terminal_code, o.code as operator_code, s.gross_total, s.net_total,
                s.paid_total, s.change_total, s.freight_total
           from pdv.sales s join pdv.cash_sessions cs on cs.id = s.cash_session_id
           join pdv.terminals t on t.id = cs.terminal_id join pdv.operators o on o.id = s.operator_id
          where s.cash_session_id = $1 and s.number = $2`,
        [cashSessionId, saleNumber],
      );
      if (!s) return null;
      const itens = await tx.query<{
        line_number: number; product_code: string; description: string; ncm: string | null; cfop: string;
        unit_symbol: string; quantity: number; unit_price_gross: number; total_gross: number; discount_amount: number;
      }>(
        `select si.line_number, si.product_code, si.description, si.ncm, si.cfop, si.unit_symbol, si.quantity,
                si.unit_price_gross, si.total_gross, si.discount_amount
           from pdv.sale_items si
          where si.sale_id = $1 and not si.is_voided order by si.line_number`,
        [s.id],
      );
      const pags = await tx.query<{ code: number; name: string; tpag: string; amount: number }>(
        `select pm.code, pm.name, coalesce(sp.nfce_payment_type_code, pm.nfce_payment_type_code, '99') as tpag, sp.amount
           from pdv.sale_payments sp join pdv.payment_methods pm on pm.id = sp.payment_method_id
          where sp.sale_id = $1 order by sp.line_number`,
        [s.id],
      );
      const c = (v: number) => Math.round(v * 100);
      const desconto = itens.reduce((a, i) => a + c(i.discount_amount), 0);
      return {
        saleId: s.id,
        cashSessionId,
        saleNumber,
        status: s.status,
        terminalCode: s.terminal_code,
        storeId: s.store_id,
        operatorId: s.operator_code,
        customer: null,
        items: itens.map((i) => ({
          itemNumber: i.line_number,
          productCode: i.product_code,
          description: i.description,
          ncm: i.ncm,
          cfop: i.cfop,
          unit: i.unit_symbol,
          quantity: i.quantity,
          unitPriceCentavos: c(i.unit_price_gross),
          totalCentavos: c(i.total_gross),
          discountCentavos: c(i.discount_amount),
        })),
        payments: pags.map((p) => ({ methodCode: p.code, description: p.name, tPag: p.tpag, amountCentavos: c(p.amount) })),
        totals: {
          grossCentavos: c(s.gross_total),
          discountCentavos: desconto,
          surchargeCentavos: 0,
          freightCentavos: c(s.freight_total),
          netCentavos: c(s.net_total),
          paidCentavos: c(s.paid_total),
          changeCentavos: c(s.change_total),
        },
      };
    },
  } as unknown as VendaLeituraService;
}

/** Impressora que guarda o que recebeu (e pode falhar de propósito). */
export function impressoraDeTeste(falhar = false) {
  const impressos: Array<{ titulo: string; linhas: string[]; terminalCode: number }> = [];
  return {
    impressos,
    async imprimir(p: { titulo: string; linhas: string[]; terminalCode: number }) {
      if (falhar) throw new Error("impressora desligada");
      impressos.push(p);
    },
  };
}

export async function fechar(db: DbService) {
  await (db as unknown as { onModuleDestroy(): Promise<void> }).onModuleDestroy();
}
