import { Injectable } from "@nestjs/common";
import type { Sql } from "../../../db/db.service";

export interface FormaRow {
  id: number;
  code: number;
  name: string;
  kind: string;
  allows_change: boolean;
  requires_customer: boolean;
  requires_bank_account: boolean;
  locks_installments: boolean;
  default_term_days: number;
  default_installments: number;
  max_installments: number;
  card_entry_mode: "pos" | "tef" | null;
  nfce_payment_type_code: string | null;
  is_virtual: boolean;
  is_active: boolean;
  /** Forma em que o lançamento é gravado (a própria, ou a 6 CARTÃO para -1/-2). */
  rec_id: number;
  rec_code: number;
  rec_name: string;
  rec_nfce_payment_type_code: string | null;
}

export interface ClienteCreditoRow {
  id: number;
  code: string;
  legal_name: string;
  status: string;
  credit_limit: number;
  credit_status: "released" | "negative" | "blocked" | "inactive";
  is_final_consumer: boolean;
  default_term_days: number | null;
  default_installments: number | null;
}

export interface LancamentoRow {
  id: number;
  line_number: number;
  receivable_code: string | null;
  amount: number;
  method_code: number;
  kind: string;
  allows_change: boolean;
  requires_customer: boolean;
  tef_aprovado: boolean;
  tem_delivery: boolean;
}

export interface ParcelaRow {
  id: number;
  installment_number: number;
  amount: number;
  due_date: string;
  status: string;
}

export interface LinhaListagem {
  line_number: number;
  receivable_code: string | null;
  method_code: number;
  method_name: string;
  installment_number: number;
  installments_total: number;
  inst_amount: number;
  term_days: number;
  due_date: string;
  document_number: string | null;
  document_check_digit: string | null;
  bank_slip_number: string | null;
  cba_code: number | null;
  cba_bank_code: string | null;
  cba_branch: string | null;
  cba_account: string | null;
  cba_bank_name: string | null;
  chk_bank_code: string | null;
  chk_branch: string | null;
  chk_account: string | null;
  chk_bank_name: string | null;
  chk_account_code: string | null;
  chk_owner_code: string | null;
  chk_owner_name: string | null;
  card_nsu: string | null;
  card_authorization: string | null;
  card_acquirer_code: string | null;
  card_acquirer_name: string | null;
  card_dcp: number | null;
  card_brand: string | null;
  card_pix_e2e: string | null;
  tef_vinculado: number | null;
  dl_notes: string | null;
  dl_label: string | null;
  dl_tendered: number | null;
  dl_change: number | null;
  dl_fee: number | null;
  dl_status: string | null;
  dl_driver_code: number | null;
  dl_driver_name: string | null;
  dl_customer_code: string | null;
  dl_customer_name: string | null;
  dl_customer_tax_id: string | null;
  dl_person_type: string | null;
  dl_street: string | null;
  dl_number: string | null;
  dl_district: string | null;
  dl_complement: string | null;
  dl_zip: string | null;
  dl_city_code: number | null;
  dl_city_name: string | null;
  dl_state: string | null;
}

/** SQL dos lançamentos de pagamento, parcelas e detalhes (cartão, cheque, delivery). Não decide nada. */
@Injectable()
export class PagamentoRepository {
  formaPorCodigo(sql: Sql, codigo: number): Promise<FormaRow | null> {
    return sql.one<FormaRow>(
      `select pm.id, pm.code, pm.name, pm.kind, pm.allows_change, pm.requires_customer, pm.requires_bank_account,
              pm.locks_installments, pm.default_term_days, pm.default_installments, pm.max_installments,
              pm.card_entry_mode, pm.nfce_payment_type_code, pm.is_virtual, pm.is_active,
              rec.id as rec_id, rec.code as rec_code, rec.name as rec_name,
              rec.nfce_payment_type_code as rec_nfce_payment_type_code
         from pdv.payment_methods pm
         join pdv.payment_methods rec on rec.id = coalesce(pm.records_as_method_id, pm.id)
        where pm.code = $1`,
      [codigo],
    );
  }

  clientePorId(sql: Sql, id: number): Promise<ClienteCreditoRow | null> {
    return sql.one<ClienteCreditoRow>(
      `select id, code, legal_name, status, credit_limit, credit_status, is_final_consumer, default_term_days, default_installments
         from pdv.customers where id = $1`,
      [id],
    );
  }

  clientePorCodigo(sql: Sql, codigo: string): Promise<ClienteCreditoRow | null> {
    return sql.one<ClienteCreditoRow>(
      `select id, code, legal_name, status, credit_limit, credit_status, is_final_consumer, default_term_days, default_installments
         from pdv.customers where code = $1 and deleted_at is null`,
      [codigo],
    );
  }

  /** Crédito em uso: parcelas em aberto de formas a prazo, em vendas não estornadas do cliente. */
  async creditoEmUso(sql: Sql, customerId: number): Promise<number> {
    const r = await sql.one<{ total: number }>(
      `select coalesce(sum(pi.amount), 0) as total
         from pdv.payment_installments pi
         join pdv.sale_payments sp on sp.id = pi.sale_payment_id
         join pdv.payment_methods pm on pm.id = sp.payment_method_id
         join pdv.sales s on s.id = sp.sale_id
        where s.customer_id = $1 and s.status <> 'cancelled' and pi.status = 'open' and pm.requires_customer`,
      [customerId],
    );
    return r?.total ?? 0;
  }

  contaDaEmpresa(sql: Sql, codigo: number): Promise<{ id: number } | null> {
    return sql.one(`select id from pdv.company_bank_accounts where code = $1 and is_active`, [codigo]);
  }

  adquirentePorCodigo(sql: Sql, codigo: string): Promise<{ id: number; name: string } | null> {
    return sql.one(`select id, name from pdv.card_acquirers where code = $1`, [codigo]);
  }

  adquirentePorNome(sql: Sql, nome: string): Promise<{ id: number; name: string } | null> {
    return sql.one(`select id, name from pdv.card_acquirers where upper(name) = upper($1) limit 1`, [nome]);
  }

  bandeira(sql: Sql, acquirerId: number, codigo: number): Promise<{ id: number; name: string } | null> {
    return sql.one(`select id, name from pdv.card_brands where acquirer_id = $1 and code = $2`, [acquirerId, codigo]);
  }

  plano(sql: Sql, brandId: number, dcp: number, parcelas: number): Promise<{ id: number } | null> {
    return sql.one(
      `select id from pdv.card_plans where card_brand_id = $1 and dcp_type = $2 and installments = $3 and is_active`,
      [brandId, dcp, parcelas],
    );
  }

  tipoNfceExiste(sql: Sql, codigo: string): Promise<{ code: string } | null> {
    return sql.one(`select code from pdv.nfce_payment_types where code = $1 and is_active`, [codigo]);
  }

  bancoExiste(sql: Sql, codigo: string): Promise<{ code: string } | null> {
    return sql.one(`select code from pdv.banks where code = $1`, [codigo]);
  }

  async inserirLancamento(
    sql: Sql,
    p: {
      saleId: number;
      methodId: number;
      semCodigoAReceber: boolean;
      amount: number;
      installments: number;
      termDays: number;
      hasDownPayment: boolean;
      keepSameDay: boolean;
      tPag: string | null;
      companyBankAccountId: number | null;
      releaseAuthorizationId: number | null;
      operatorId: number;
    },
  ): Promise<{ id: number; line_number: number; receivable_code: string | null }> {
    const r = await sql.one<{ id: number; line_number: number; receivable_code: string | null }>(
      `insert into pdv.sale_payments (sale_id, line_number, payment_method_id, receivable_code, amount, installments_count,
                                      term_days, has_down_payment, keep_same_day_of_month, nfce_payment_type_code,
                                      company_bank_account_id, release_authorization_id, operator_id)
       select $1, coalesce(max(line_number), 0) + 1, $2,
              case when $3 then null else lpad(nextval('pdv.receivable_code_seq')::text, 6, '0') end,
              $4, $5, $6, $7, $8, $9, $10, $11, $12
         from pdv.sale_payments where sale_id = $1
       returning id, line_number, receivable_code`,
      [
        p.saleId,
        p.methodId,
        p.semCodigoAReceber,
        p.amount,
        p.installments,
        p.termDays,
        p.hasDownPayment,
        p.keepSameDay,
        p.tPag,
        p.companyBankAccountId,
        p.releaseAuthorizationId,
        p.operatorId,
      ],
    );
    return r!;
  }

  async inserirParcelas(
    sql: Sql,
    paymentId: number,
    parcelas: Array<{ numero: number; entrada: boolean; valor: number; prazoDias: number; vencimento: string; documento: string | null }>,
    paga: boolean,
  ): Promise<void> {
    for (const p of parcelas) {
      await sql.query(
        `insert into pdv.payment_installments (sale_payment_id, installment_number, is_down_payment, amount, term_days,
                                               due_date, document_number, status, paid_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, case when $8 = 'paid' then now() end)`,
        [paymentId, p.numero, p.entrada, p.valor, p.prazoDias, p.vencimento, p.documento, paga ? "paid" : "open"],
      );
    }
  }

  async inserirCartao(
    sql: Sql,
    p: {
      paymentId: number;
      entryMode: "pos" | "tef";
      acquirerId: number | null;
      brandId: number | null;
      planId: number | null;
      dcp: number | null;
      brandName: string | null;
      nsu: string | null;
      authorization: string | null;
    },
  ): Promise<void> {
    await sql.query(
      `insert into pdv.sale_payment_cards (sale_payment_id, entry_mode, acquirer_id, card_brand_id, card_plan_id, dcp_type,
                                           brand_name, nsu, authorization_code)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [p.paymentId, p.entryMode, p.acquirerId, p.brandId, p.planId, p.dcp, p.brandName, p.nsu, p.authorization],
    );
  }

  contaDoCliente(sql: Sql, accountCode: string): Promise<{ id: number; customer_id: number } | null> {
    return sql.one(`select id, customer_id from pdv.customer_bank_accounts where account_code = $1 and deleted_at is null`, [accountCode]);
  }

  async inserirContaDoCliente(
    sql: Sql,
    p: { customerId: number; bank: string; branch: string; branchDigit: string | null; account: string; clearing: string; c1: string | null },
  ): Promise<number> {
    const r = await sql.one<{ id: number }>(
      `insert into pdv.customer_bank_accounts (account_code, customer_id, bank_code, branch, branch_check_digit, account,
                                               clearing_code, c1)
       values ('CH' || to_char(clock_timestamp(), 'YYMMDDHH24MISSUS'), $1, $2, $3, $4, $5, $6, $7)
       returning id`,
      [p.customerId, p.bank, p.branch, p.branchDigit, p.account, p.clearing, p.c1],
    );
    return r!.id;
  }

  async atualizarContaDoCliente(
    sql: Sql,
    id: number,
    p: { bank: string; branch: string; branchDigit: string | null; account: string; clearing: string; c1: string | null },
  ): Promise<void> {
    await sql.query(
      `update pdv.customer_bank_accounts
          set bank_code = $2, branch = $3, branch_check_digit = $4, account = $5, clearing_code = $6, c1 = $7
        where id = $1`,
      [id, p.bank, p.branch, p.branchDigit, p.account, p.clearing, p.c1],
    );
  }

  async inserirCheque(
    sql: Sql,
    p: {
      paymentId: number;
      accountId: number | null;
      ownerId: number;
      bank: string;
      branch: string;
      branchDigit: string | null;
      account: string;
      clearing: string | null;
      number: string;
      c1: string | null;
      c2: string | null;
      c3: string | null;
    },
  ): Promise<void> {
    await sql.query(
      `insert into pdv.sale_payment_checks (sale_payment_id, customer_bank_account_id, check_owner_customer_id, bank_code, branch,
                                            branch_check_digit, account, clearing_code, check_number, c1, c2, c3)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [p.paymentId, p.accountId, p.ownerId, p.bank, p.branch, p.branchDigit, p.account, p.clearing, p.number, p.c1, p.c2, p.c3],
    );
  }

  // ---------------------------------------------------------------------------------------------
  // Delivery
  // ---------------------------------------------------------------------------------------------

  motoboy(sql: Sql, codigo: number): Promise<{ id: number } | null> {
    return sql.one(`select id from pdv.delivery_drivers where code = $1 and is_active`, [codigo]);
  }

  lojaPorCodigo(sql: Sql, codigo: number): Promise<{ id: number } | null> {
    return sql.one(`select id from pdv.stores where code = $1`, [codigo]);
  }

  cidadeExiste(sql: Sql, ibge: number): Promise<{ ibge_code: number } | null> {
    return sql.one(`select ibge_code from pdv.cities where ibge_code = $1`, [ibge]);
  }

  /** Novo cliente do delivery: código "1-NNNN" seguinte ao maior da série 1. */
  async criarCliente(sql: Sql, nome: string): Promise<number> {
    const r = await sql.one<{ id: number }>(
      `insert into pdv.customers (code, person_type, legal_name, notes)
       select '1-' || lpad((coalesce(max(split_part(code, '-', 2)::int), 0) + 1)::text, 4, '0'), 'individual', $1,
              'Cadastrado pelo delivery do PDV.'
         from pdv.customers where code like '1-%'
       returning id`,
      [nome],
    );
    return r!.id;
  }

  async renomearCliente(sql: Sql, id: number, nome: string): Promise<void> {
    await sql.query(`update pdv.customers set legal_name = $2 where id = $1`, [id, nome]);
  }

  async garantirTelefone(sql: Sql, customerId: number, telefone: string): Promise<void> {
    await sql.query(
      `insert into pdv.customer_phones (customer_id, position, phone)
       select $1, coalesce(max(position), 0) + 1, $2 from pdv.customer_phones where customer_id = $1
       having not exists (select 1 from pdv.customer_phones where customer_id = $1 and phone = $2)
          and coalesce(max(position), 0) < 9`,
      [customerId, telefone],
    );
  }

  enderecoPadrao(sql: Sql, customerId: number): Promise<{ id: number } | null> {
    return sql.one(
      `select id from pdv.customer_addresses where customer_id = $1 and deleted_at is null
        order by is_default desc, id limit 1`,
      [customerId],
    );
  }

  async inserirEndereco(
    sql: Sql,
    customerId: number,
    e: { street: string; number: string | null; complement: string | null; district: string | null; city: number; phone: string | null },
  ): Promise<number> {
    const padrao = await this.enderecoPadrao(sql, customerId);
    const r = await sql.one<{ id: number }>(
      `insert into pdv.customer_addresses (customer_id, street, street_number, complement, district, city_code, phone, is_default)
       values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
      [customerId, e.street, e.number, e.complement, e.district, e.city, e.phone, !padrao],
    );
    return r!.id;
  }

  async atualizarEndereco(
    sql: Sql,
    id: number,
    e: { street: string; number: string | null; complement: string | null; district: string | null; city: number },
  ): Promise<void> {
    await sql.query(
      `update pdv.customer_addresses set street = $2, street_number = $3, complement = $4, district = $5, city_code = $6 where id = $1`,
      [id, e.street, e.number, e.complement, e.district, e.city],
    );
  }

  async inserirDelivery(
    sql: Sql,
    p: {
      paymentId: number;
      saleId: number;
      storeId: number;
      customerId: number;
      addressId: number;
      driverId: number | null;
      phone: string | null;
      fee: number;
      tendered: number;
      change: number;
      label: string;
      notes: string | null;
    },
  ): Promise<void> {
    await sql.query(
      `insert into pdv.sale_deliveries (sale_payment_id, sale_id, store_id, customer_id, customer_address_id, delivery_driver_id,
                                        phone, fee, amount_tendered, change_amount, payment_method_label, notes)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [p.paymentId, p.saleId, p.storeId, p.customerId, p.addressId, p.driverId, p.phone, p.fee, p.tendered, p.change, p.label, p.notes],
    );
  }

  /** Frete da venda = soma das taxas dos deliveries que ainda existem. */
  async recalcularFrete(sql: Sql, saleId: number): Promise<void> {
    await sql.query(
      `update pdv.sales set freight_total = (select coalesce(sum(fee), 0) from pdv.sale_deliveries where sale_id = $1) where id = $1`,
      [saleId],
    );
  }

  async trocarClienteDaVenda(sql: Sql, saleId: number, customerId: number): Promise<void> {
    await sql.query(`update pdv.sales set customer_id = $2 where id = $1`, [saleId, customerId]);
  }

  // ---------------------------------------------------------------------------------------------
  // Leitura, exclusão e edição
  // ---------------------------------------------------------------------------------------------

  listar(sql: Sql, saleId: number): Promise<LinhaListagem[]> {
    return sql.query<LinhaListagem>(
      `select sp.line_number, sp.receivable_code, pm.code as method_code, pm.name as method_name,
              pi.installment_number, count(*) over (partition by sp.id)::int as installments_total,
              pi.amount as inst_amount, pi.term_days, to_char(pi.due_date, 'YYYY-MM-DD') as due_date,
              pi.document_number, pi.document_check_digit, pi.bank_slip_number,
              cba.code as cba_code, cba.bank_code as cba_bank_code, cba.branch as cba_branch,
              cba.account || coalesce('-' || cba.account_check_digit, '') as cba_account, cbb.name as cba_bank_name,
              chk.bank_code as chk_bank_code, chk.branch as chk_branch, chk.account as chk_account, chb.name as chk_bank_name,
              cbc.account_code as chk_account_code, own.code as chk_owner_code, own.legal_name as chk_owner_name,
              card.nsu as card_nsu, card.authorization_code as card_authorization, acq.code as card_acquirer_code,
              acq.name as card_acquirer_name, card.dcp_type as card_dcp,
              coalesce(card.brand_name, br.name) as card_brand, card.pix_e2e_id as card_pix_e2e,
              (select t.id from pdv.tef_transactions t where t.sale_payment_id = sp.id and t.status = 'approved' limit 1) as tef_vinculado,
              dl.notes as dl_notes, dl.payment_method_label as dl_label, dl.amount_tendered as dl_tendered,
              dl.change_amount as dl_change, dl.fee as dl_fee, dl.status as dl_status,
              drv.code as dl_driver_code, drv.name as dl_driver_name,
              dc.code as dl_customer_code, dc.legal_name as dl_customer_name, dc.tax_id as dl_customer_tax_id,
              dc.person_type as dl_person_type, da.street as dl_street, da.street_number as dl_number,
              da.district as dl_district, da.complement as dl_complement, da.zip_code as dl_zip,
              da.city_code as dl_city_code, ci.name as dl_city_name, st.abbreviation as dl_state
         from pdv.sale_payments sp
         join pdv.payment_methods pm on pm.id = sp.payment_method_id
         join pdv.payment_installments pi on pi.sale_payment_id = sp.id
         left join pdv.company_bank_accounts cba on cba.id = sp.company_bank_account_id
         left join pdv.banks cbb on cbb.code = cba.bank_code
         left join pdv.sale_payment_checks chk on chk.sale_payment_id = sp.id
         left join pdv.banks chb on chb.code = chk.bank_code
         left join pdv.customer_bank_accounts cbc on cbc.id = chk.customer_bank_account_id
         left join pdv.customers own on own.id = chk.check_owner_customer_id
         left join pdv.sale_payment_cards card on card.sale_payment_id = sp.id
         left join pdv.card_acquirers acq on acq.id = card.acquirer_id
         left join pdv.card_brands br on br.id = card.card_brand_id
         left join pdv.sale_deliveries dl on dl.sale_payment_id = sp.id
         left join pdv.delivery_drivers drv on drv.id = dl.delivery_driver_id
         left join pdv.customers dc on dc.id = dl.customer_id
         left join pdv.customer_addresses da on da.id = dl.customer_address_id
         left join pdv.cities ci on ci.ibge_code = da.city_code
         left join pdv.states st on st.ibge_code = ci.state_code
        where sp.sale_id = $1
        order by sp.line_number, pi.installment_number`,
      [saleId],
    );
  }

  lancamento(sql: Sql, saleId: number, lineNumber: number): Promise<LancamentoRow | null> {
    return sql.one<LancamentoRow>(
      `select sp.id, sp.line_number, sp.receivable_code, sp.amount, pm.code as method_code, pm.kind, pm.allows_change, pm.requires_customer,
              exists (select 1 from pdv.tef_transactions t where t.sale_payment_id = sp.id and t.status = 'approved') as tef_aprovado,
              exists (select 1 from pdv.sale_deliveries d where d.sale_payment_id = sp.id) as tem_delivery
         from pdv.sale_payments sp join pdv.payment_methods pm on pm.id = sp.payment_method_id
        where sp.sale_id = $1 and sp.line_number = $2`,
      [saleId, lineNumber],
    );
  }

  /**
   * Lançamento (pelo código a receber) que um cancelamento/desfazimento TEF já tirou desta venda —
   * gravado no evento (`tef_events.payload.pagamento_removido`) pelo módulo TEF.
   */
  async removidoPorCancelamentoTef(sql: Sql, saleId: number, receivableCode: string): Promise<{ line_number: number } | null> {
    return sql.one<{ line_number: number }>(
      `select (e.payload -> 'pagamento_removido' ->> 'line_number')::int as line_number
         from pdv.tef_transactions t
         join pdv.tef_events e on e.nsu = t.nsu and e.terminal_id = t.terminal_id
        where t.sale_id = $1 and t.status in ('cancelled', 'reversed')
          and (e.payload -> 'pagamento_removido' ->> 'sale_id')::bigint = $1
          and e.payload -> 'pagamento_removido' ->> 'receivable_code' = $2
        order by e.id desc
        limit 1`,
      [saleId, receivableCode],
    );
  }

  async excluir(sql: Sql, paymentId: number): Promise<void> {
    await sql.query(`delete from pdv.sale_payments where id = $1`, [paymentId]);
  }

  parcelas(sql: Sql, paymentId: number): Promise<ParcelaRow[]> {
    return sql.query<ParcelaRow>(
      `select id, installment_number, amount, to_char(due_date, 'YYYY-MM-DD') as due_date, status
         from pdv.payment_installments where sale_payment_id = $1 order by installment_number`,
      [paymentId],
    );
  }

  async atualizarParcela(sql: Sql, id: number, p: { valor: number; vencimento: string; prazoDias: number; documento: string | null }): Promise<void> {
    await sql.query(
      `update pdv.payment_installments
          set amount = $2, due_date = $3, term_days = $4, document_number = coalesce($5, document_number)
        where id = $1`,
      [id, p.valor, p.vencimento, p.prazoDias, p.documento],
    );
  }

  async atualizarLancamento(
    sql: Sql,
    id: number,
    p: { valor: number; prazoDias: number; contaId: number | null | undefined; releaseAuthorizationId?: number },
  ): Promise<void> {
    await sql.query(
      `update pdv.sale_payments
          set amount = $2, term_days = $3,
              company_bank_account_id = case when $4::boolean then $5::bigint else company_bank_account_id end,
              release_authorization_id = coalesce($6::bigint, release_authorization_id)
        where id = $1`,
      [id, p.valor, p.prazoDias, p.contaId !== undefined, p.contaId ?? null, p.releaseAuthorizationId ?? null],
    );
  }

  async hoje(sql: Sql): Promise<{ hoje: string; agora: string }> {
    return (await sql.one<{ hoje: string; agora: string }>(
      `select to_char((now() at time zone 'America/Sao_Paulo')::date, 'YYYY-MM-DD') as hoje,
              to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS') as agora`,
    ))!;
  }
}
