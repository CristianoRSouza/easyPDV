import { Injectable } from "@nestjs/common";
import type { Sql } from "../../../db/db.service";

const AGORA_SP = `to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS')`;

export interface TerminalRow {
  id: number;
  code: number;
  store_id: number;
  store_code: number;
}

export interface OperadorRow {
  id: number;
  code: number;
  name: string;
  max_discount_percent: number | null;
}

export interface CaixaRow {
  id: number;
  terminal_id: number;
  terminal_code: number;
  status: string;
  e_de_hoje: boolean;
  operator_id: number;
  operator_code: number;
  operator_name: string;
}

export interface VendaRow {
  id: number;
  cash_session_id: number;
  number: number;
  status: "open" | "closed" | "cancelled";
  terminal_id: number;
  terminal_code: number;
  store_id: number;
  operator_id: number;
  customer_id: number;
  adjustment_type: "percent" | "amount";
  adjustment_percent: number;
  adjustment_amount: number;
  product_adjustment_percent: number;
  product_adjustment_amount: number;
  service_adjustment_percent: number;
  service_adjustment_amount: number;
  gross_total: number;
  net_total: number;
  cost_total: number;
  freight_total: number;
  other_receipts_total: number;
  paid_total: number;
  change_total: number;
  items_count: number;
  goods_quantity: number;
}

export interface CabecalhoRow {
  id: number;
  number: number;
  cash_session_id: number;
  d_data: string;
  operator_code: number;
  seller_code: number;
  seller_name: string;
  customer_code: string;
  customer_name: string;
  customer_tax_id: string | null;
  receipt_preference: string | null;
}

export interface ItemRow {
  id: number;
  line_number: number;
  /** public.products.id gravado no item (sem FK); nulo nas vendas anteriores à migração 0005. */
  product_public_id: string | null;
  n_codigoproduto: number;
  product_code: string;
  description: string;
  unit_symbol: string;
  ncm: string | null;
  cfop: string | null;
  is_service: boolean;
  /** Snapshot: a unidade aceita quantidade fracionada. */
  is_fractional: boolean;
  quantity: number;
  unit_price_gross: number;
  unit_price_net: number;
  unit_cost: number;
  total_gross: number;
  discount_amount: number;
  surcharge_amount: number;
  total_net: number;
  is_voided: boolean;
}

/** Produto de `pdv.catalog_products` (lido de public) — vira snapshot no item. */
export interface ProdutoRow {
  public_id: string;
  code: number;
  name: string;
  price: number;
  ncm: string | null;
  cest: string | null;
  cfop: string;
  tax_origin: number;
  is_service: boolean;
  is_fractional: boolean;
  unit_symbol: string;
}

export interface PagamentoTrocoRow {
  id: number;
  amount: number;
  change_amount: number;
  allows_change: boolean;
}

export interface ClienteRow {
  id: number;
  code: string;
  legal_name: string;
  tax_id: string | null;
  status: string;
  is_final_consumer: boolean;
  receipt_preference: string | null;
}

const COLUNAS_VENDA = `
  s.id, s.cash_session_id, s.number, s.status, cs.terminal_id, t.code as terminal_code, t.store_id,
  s.operator_id, s.customer_id, s.adjustment_type, s.adjustment_percent, s.adjustment_amount,
  s.product_adjustment_percent, s.product_adjustment_amount, s.service_adjustment_percent,
  s.service_adjustment_amount, s.gross_total, s.net_total, s.cost_total, s.freight_total,
  s.other_receipts_total, s.paid_total, s.change_total, s.items_count, s.goods_quantity`;

// Tudo do próprio item (snapshot): o cadastro (public) pode mudar ou sumir depois da venda.
const COLUNAS_ITEM = `
  i.id, i.line_number, i.product_public_id,
  coalesce(i.product_catalog_code, case when i.product_code ~ '^[0-9]{1,9}$' then i.product_code::int end) as n_codigoproduto,
  i.product_code, i.description, i.unit_symbol, i.ncm, i.cfop, i.is_service, i.is_fractional, i.quantity,
  i.unit_price_gross, i.unit_price_net, i.unit_cost, i.total_gross, i.discount_amount, i.surcharge_amount,
  i.total_net, i.is_voided`;

/** SQL da venda (`pdv.sales`, `pdv.sale_items`) e das leituras de apoio. Não decide nada. */
@Injectable()
export class VendaRepository {
  terminalPorCodigo(sql: Sql, codigo: number): Promise<TerminalRow | null> {
    return sql.one<TerminalRow>(
      `select t.id, t.code, t.store_id, s.code as store_code
         from pdv.terminals t join pdv.stores s on s.id = t.store_id
        where t.code = $1`,
      [codigo],
    );
  }

  operadorPorCodigo(sql: Sql, codigo: number): Promise<OperadorRow | null> {
    return sql.one<OperadorRow>(
      `select o.id, o.code, o.name, al.max_discount_percent
         from pdv.operators o join pdv.access_levels al on al.id = o.access_level_id
        where o.code = $1`,
      [codigo],
    );
  }

  operadorPorId(sql: Sql, id: number): Promise<OperadorRow | null> {
    return sql.one<OperadorRow>(
      `select o.id, o.code, o.name, al.max_discount_percent
         from pdv.operators o join pdv.access_levels al on al.id = o.access_level_id
        where o.id = $1`,
      [id],
    );
  }

  caixa(sql: Sql, cashSessionId: number): Promise<CaixaRow | null> {
    return sql.one<CaixaRow>(
      `select cs.id, cs.terminal_id, t.code as terminal_code, cs.status,
              cs.business_date = (now() at time zone 'America/Sao_Paulo')::date as e_de_hoje,
              cs.operator_id, o.code as operator_code, o.name as operator_name
         from pdv.cash_sessions cs
         join pdv.terminals t on t.id = cs.terminal_id
         join pdv.operators o on o.id = cs.operator_id
        where cs.id = $1`,
      [cashSessionId],
    );
  }

  /** Próximo n_codigocupom: a linha do caixa fica travada até o fim da transação. */
  async proximoNumero(sql: Sql, cashSessionId: number): Promise<number> {
    const r = await sql.one<{ last_sale_number: number }>(
      `update pdv.cash_sessions set last_sale_number = last_sale_number + 1
        where id = $1 returning last_sale_number`,
      [cashSessionId],
    );
    return r!.last_sale_number;
  }

  consumidorFinal(sql: Sql): Promise<ClienteRow | null> {
    return sql.one<ClienteRow>(
      `select id, code, legal_name, tax_id, status, is_final_consumer, receipt_preference
         from pdv.customers where is_final_consumer and deleted_at is null
        order by id limit 1`,
    );
  }

  clientePorCodigo(sql: Sql, codigo: string): Promise<ClienteRow | null> {
    return sql.one<ClienteRow>(
      `select id, code, legal_name, tax_id, status, is_final_consumer, receipt_preference
         from pdv.customers where code = $1 and deleted_at is null`,
      [codigo],
    );
  }

  vendaAbertaDoCaixa(sql: Sql, cashSessionId: number): Promise<{ id: number; number: number } | null> {
    return sql.one(`select id, number from pdv.sales where cash_session_id = $1 and status = 'open'`, [cashSessionId]);
  }

  async inserirVenda(sql: Sql, p: { cashSessionId: number; number: number; operatorId: number; customerId: number }): Promise<number> {
    const r = await sql.one<{ id: number }>(
      `insert into pdv.sales (cash_session_id, number, operator_id, seller_id, customer_id)
       values ($1, $2, $3, $3, $4) returning id`,
      [p.cashSessionId, p.number, p.operatorId, p.customerId],
    );
    return r!.id;
  }

  /** Venda pela chave natural (n_controlecaixa, n_codigocupom). `travar` = select ... for update. */
  vendaPorNumero(sql: Sql, cashSessionId: number, number: number, travar = false): Promise<VendaRow | null> {
    return sql.one<VendaRow>(
      `select ${COLUNAS_VENDA}
         from pdv.sales s
         join pdv.cash_sessions cs on cs.id = s.cash_session_id
         join pdv.terminals t on t.id = cs.terminal_id
        where s.cash_session_id = $1 and s.number = $2
        ${travar ? "for update of s" : ""}`,
      [cashSessionId, number],
    );
  }

  vendaPorId(sql: Sql, saleId: number): Promise<VendaRow | null> {
    return sql.one<VendaRow>(
      `select ${COLUNAS_VENDA}
         from pdv.sales s
         join pdv.cash_sessions cs on cs.id = s.cash_session_id
         join pdv.terminals t on t.id = cs.terminal_id
        where s.id = $1`,
      [saleId],
    );
  }

  cabecalho(sql: Sql, saleId: number): Promise<CabecalhoRow | null> {
    return sql.one<CabecalhoRow>(
      `select s.id, s.number, s.cash_session_id,
              to_char(s.created_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS') as d_data,
              op.code as operator_code, se.code as seller_code, se.name as seller_name,
              c.code as customer_code, c.legal_name as customer_name, c.tax_id as customer_tax_id,
              c.receipt_preference
         from pdv.sales s
         join pdv.operators op on op.id = s.operator_id
         join pdv.operators se on se.id = s.seller_id
         join pdv.customers c on c.id = s.customer_id
        where s.id = $1`,
      [saleId],
    );
  }

  itens(sql: Sql, saleId: number): Promise<ItemRow[]> {
    return sql.query<ItemRow>(
      `select ${COLUNAS_ITEM}
         from pdv.sale_items i
        where i.sale_id = $1
        order by i.line_number`,
      [saleId],
    );
  }

  item(sql: Sql, saleId: number, lineNumber: number): Promise<ItemRow | null> {
    return sql.one<ItemRow>(
      `select ${COLUNAS_ITEM}
         from pdv.sale_items i
        where i.sale_id = $1 and i.line_number = $2`,
      [saleId, lineNumber],
    );
  }

  /**
   * Produto vendável pelo código: ativo em public (escondido da grade continua vendável, como o
   * `show_on_pos` do legado). Lido de `pdv.catalog_products`; nunca grava em public.
   */
  produtoPorCodigo(sql: Sql, codigo: number): Promise<ProdutoRow | null> {
    return sql.one<ProdutoRow>(
      `select p.public_id, p.code, p.name, p.price, p.ncm, p.cest, p.cfop, p.tax_origin, p.is_service, p.is_fractional,
              p.unit_symbol
         from pdv.catalog_products p
        where p.code = $1 and p.is_active`,
      [codigo],
    );
  }

  /** Grava o item com o SNAPSHOT do produto (sem FK para cadastro; `product_id` fica nulo). */
  async inserirItem(sql: Sql, saleId: number, p: ProdutoRow, quantidade: number): Promise<number> {
    const r = await sql.one<{ line_number: number }>(
      `insert into pdv.sale_items (sale_id, line_number, product_id, product_public_id, product_catalog_code, product_code,
                                   description, unit_symbol, ncm, cfop, cest, tax_origin, is_service, is_fractional,
                                   quantity, unit_price_gross, unit_price_net, unit_cost, total_gross, total_net)
       select $1, coalesce(max(line_number), 0) + 1, null, $2, $3::int, $3::int::text, $4, $5, $6, $7, $8, $9, $10, $11,
              $12, $13, $13, 0, 0, 0
         from pdv.sale_items where sale_id = $1
       returning line_number`,
      [saleId, p.public_id, p.code, p.name, p.unit_symbol, p.ncm, p.cfop, p.cest, p.tax_origin, p.is_service,
       p.is_fractional, quantidade, p.price],
    );
    return r!.line_number;
  }

  /** Quem aplicou o ajuste geral e quem o liberou (op. 32), ou `null` se não houve liberação. */
  ajusteRegistrado(sql: Sql, saleId: number): Promise<{ aplicou: number | null; liberou: number | null } | null> {
    return sql.one(
      `select adjustment_operator_id as aplicou, adjustment_released_by_operator_id as liberou from pdv.sales where id = $1`,
      [saleId],
    );
  }

  async alterarQuantidade(sql: Sql, itemId: number, quantidade: number): Promise<void> {
    await sql.query(`update pdv.sale_items set quantity = $2 where id = $1`, [itemId, quantidade]);
  }

  async estornarItem(sql: Sql, itemId: number, operatorId: number): Promise<void> {
    await sql.query(
      `update pdv.sale_items set is_voided = true, voided_at = now(), voided_by_operator_id = $2 where id = $1`,
      [itemId, operatorId],
    );
  }

  async gravarValoresDoItem(
    sql: Sql,
    itemId: number,
    v: { totalGross: number; discount: number; surcharge: number; totalNet: number; unitNet: number },
  ): Promise<void> {
    await sql.query(
      `update pdv.sale_items
          set total_gross = $2, discount_amount = $3, surcharge_amount = $4, total_net = $5, unit_price_net = $6
        where id = $1
          and (total_gross, discount_amount, surcharge_amount, total_net, unit_price_net)
              is distinct from ($2::numeric, $3::numeric, $4::numeric, $5::numeric, $6::numeric)`,
      [itemId, v.totalGross, v.discount, v.surcharge, v.totalNet, v.unitNet],
    );
  }

  async gravarAjuste(
    sql: Sql,
    saleId: number,
    a: {
      tipo: "percent" | "amount";
      percentual: number;
      valor: number;
      /** `operators.id` de quem aplicou; `null` ao remover o ajuste. */
      aplicouId: number | null;
      liberouId: number | null;
      authorizationId: number | null;
    },
  ): Promise<void> {
    await sql.query(
      `update pdv.sales
          set adjustment_type = $2, adjustment_percent = $3, adjustment_amount = $4,
              adjustment_operator_id = $5, adjustment_released_by_operator_id = $6,
              adjustment_release_authorization_id = $7
        where id = $1`,
      [saleId, a.tipo, a.percentual, a.valor, a.aplicouId, a.liberouId, a.authorizationId],
    );
  }

  async gravarTotais(
    sql: Sql,
    saleId: number,
    t: {
      adjustmentAmount: number | null; // só no modo percentual (valor calculado)
      productPercent: number;
      productAmount: number;
      servicePercent: number;
      serviceAmount: number;
      gross: number;
      net: number;
      cost: number;
      otherReceipts: number;
      paid: number;
      change: number;
      itemsCount: number;
      goodsQuantity: number;
    },
  ): Promise<void> {
    await sql.query(
      `update pdv.sales
          set adjustment_amount = coalesce($2, adjustment_amount),
              product_adjustment_percent = $3, product_adjustment_amount = $4,
              service_adjustment_percent = $5, service_adjustment_amount = $6,
              gross_total = $7, net_total = $8, cost_total = $9, other_receipts_total = $10,
              paid_total = $11, change_total = $12, items_count = $13, goods_quantity = $14
        where id = $1`,
      [
        saleId,
        t.adjustmentAmount,
        t.productPercent,
        t.productAmount,
        t.servicePercent,
        t.serviceAmount,
        t.gross,
        t.net,
        t.cost,
        t.otherReceipts,
        t.paid,
        t.change,
        t.itemsCount,
        t.goodsQuantity,
      ],
    );
  }

  pagamentosParaTroco(sql: Sql, saleId: number): Promise<PagamentoTrocoRow[]> {
    return sql.query<PagamentoTrocoRow>(
      `select sp.id, sp.amount, sp.change_amount, pm.allows_change
         from pdv.sale_payments sp join pdv.payment_methods pm on pm.id = sp.payment_method_id
        where sp.sale_id = $1
        order by sp.line_number`,
      [saleId],
    );
  }

  async gravarTroco(sql: Sql, paymentId: number, trocoReais: number): Promise<void> {
    await sql.query(`update pdv.sale_payments set change_amount = $2 where id = $1 and change_amount <> $2`, [paymentId, trocoReais]);
  }

  async contarPagamentos(sql: Sql, saleId: number): Promise<number> {
    const r = await sql.one<{ n: number }>(`select count(*)::int as n from pdv.sale_payments where sale_id = $1`, [saleId]);
    return r?.n ?? 0;
  }

  async trocarCliente(sql: Sql, saleId: number, customerId: number): Promise<void> {
    await sql.query(`update pdv.sales set customer_id = $2 where id = $1`, [saleId, customerId]);
  }

  async fechar(sql: Sql, saleId: number): Promise<void> {
    await sql.query(`update pdv.sales set status = 'closed', closed_at = now() where id = $1 and status = 'open'`, [saleId]);
  }

  /** TEF aprovado e não cancelado ligado à venda (bloqueia o estorno). */
  async tefAprovados(sql: Sql, saleId: number): Promise<string[]> {
    const rows = await sql.query<{ nsu: string }>(
      `select nsu from pdv.tef_transactions where sale_id = $1 and status = 'approved' order by id`,
      [saleId],
    );
    return rows.map((r) => r.nsu);
  }

  async nfceValida(sql: Sql, saleId: number): Promise<{ number: number; status: string } | null> {
    return sql.one(
      `select number, status from pdv.nfce_documents where sale_id = $1 and status in ('pending', 'authorized') limit 1`,
      [saleId],
    );
  }

  async cancelar(
    sql: Sql,
    saleId: number,
    p: { motivo: string; operatorId: number; releasedById: number; authorizationId: number | null },
  ): Promise<void> {
    await sql.query(
      `update pdv.sales
          set status = 'cancelled', cancelled_at = now(), closed_at = null, cancel_reason = $2,
              cancelled_by_operator_id = $3, cancel_released_by_operator_id = $4,
              cancel_release_authorization_id = $5
        where id = $1`,
      [saleId, p.motivo, p.operatorId, p.releasedById, p.authorizationId],
    );
    // Parcelas a receber deixam de valer (liberam o crédito do cliente).
    await sql.query(
      `update pdv.payment_installments set status = 'cancelled', paid_at = null
        where sale_payment_id in (select id from pdv.sale_payments where sale_id = $1)`,
      [saleId],
    );
  }

  /** Lançamentos para a NFC-e: forma gravada, tPag efetivo e valor entregue. */
  pagamentosParaFiscal(sql: Sql, saleId: number): Promise<Array<{ method_code: number; method_name: string; tpag: string; amount: number }>> {
    return sql.query(
      `select pm.code as method_code, pm.name as method_name,
              coalesce(sp.nfce_payment_type_code, pm.nfce_payment_type_code, '99') as tpag, sp.amount
         from pdv.sale_payments sp join pdv.payment_methods pm on pm.id = sp.payment_method_id
        where sp.sale_id = $1
        order by sp.line_number`,
      [saleId],
    );
  }

  /** Cliente e operador (ids internos) da venda para a NFC-e. */
  dadosFiscais(sql: Sql, saleId: number): Promise<{
    customer_id: number;
    customer_code: string;
    customer_name: string;
    customer_tax_id: string | null;
    is_final_consumer: boolean;
  } | null> {
    return sql.one(
      `select c.id as customer_id, c.code as customer_code, c.legal_name as customer_name,
              c.tax_id as customer_tax_id, c.is_final_consumer
         from pdv.sales s join pdv.customers c on c.id = s.customer_id
        where s.id = $1`,
      [saleId],
    );
  }

  agoraSp(sql: Sql): Promise<{ agora: string } | null> {
    return sql.one(`select ${AGORA_SP} as agora`);
  }
}
