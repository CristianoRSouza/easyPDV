import { Injectable } from "@nestjs/common";
import { DbService, type Sql } from "../../../db/db.service";

export interface FormaPdvRow {
  code: number;
  name: string;
  allows_change: boolean;
  requires_customer: boolean;
  is_favorite: boolean;
  is_hidden: boolean;
  sort_order: number;
}

/** Leituras de cadastro do PDV (SQL à mão; nenhuma decisão aqui). */
@Injectable()
export class CatalogoRepositorio {
  constructor(private readonly db: DbService) {}

  /** Grade do PDV: produtos de `public` pela view `pdv.catalog_products` (migração 0005). */
  produtosPdv() {
    return this.db.query<{ code: number; barcode: string | null; name: string; price: number; unit_symbol: string; image_url: string | null }>(
      `select p.code, p.barcode, p.name, p.price, p.unit_symbol, p.image_url
         from pdv.catalog_products p
        where p.show_on_pos
        order by p.name, p.code`,
    );
  }

  /** Comandas abertas da loja, com soma e primeiro movimento dos itens em aberto. */
  comandasAbertas(storeCode: number) {
    return this.db.query<{
      id: number;
      number: string;
      table_number: string | null;
      customer_name: string | null;
      total: number;
      inicio: Date;
      agora: Date;
    }>(
      `select t.id, t.number, t.table_number, t.customer_name,
              coalesce(sum(i.total) filter (where i.status = 'open'), 0) as total,
              coalesce(min(i.created_at) filter (where i.status = 'open'), t.opened_at) as inicio,
              now() as agora
         from pdv.tabs t
         join pdv.stores s on s.id = t.store_id
         left join pdv.tab_items i on i.tab_id = t.id
        where s.code = $1 and t.status = 'open' and t.deleted_at is null
        group by t.id
        order by t.number`,
      [storeCode],
    );
  }

  /**
   * Formas do PDV com a preferência do escopo: a do operador (se houver) vence a do terminal
   * (operator_id nulo). Sem preferência: não favorito, visível, `default_sort_order`.
   */
  formasPdv(terminalId: number | null, operatorId: number | null): Promise<FormaPdvRow[]> {
    return this.db.query<FormaPdvRow>(
      `select pm.code, pm.name, pm.allows_change, pm.requires_customer,
              coalesce(pr.is_favorite, false) as is_favorite,
              coalesce(pr.is_hidden, false) as is_hidden,
              coalesce(pr.sort_order, pm.default_sort_order) as sort_order
         from pdv.payment_methods pm
         left join lateral (
           select p.is_favorite, p.is_hidden, p.sort_order
             from pdv.payment_method_preferences p
            where p.payment_method_id = pm.id and p.terminal_id = $1
              and (p.operator_id is null or p.operator_id = $2)
            order by p.operator_id nulls last
            limit 1
         ) pr on true
        where pm.show_on_pos and pm.is_active
        order by 7, pm.code`,
      [terminalId, operatorId],
    );
  }

  formaPorCodigo(code: number, sql: Sql = this.db) {
    return sql.one<{ id: number; is_active: boolean }>(`select id, is_active from pdv.payment_methods where code = $1`, [code]);
  }

  async gravarPreferencia(
    p: { terminalId: number; formaId: number; favorito: boolean; escondido: boolean; ordem: number },
    sql: Sql = this.db,
  ): Promise<void> {
    await sql.query(
      `insert into pdv.payment_method_preferences (terminal_id, operator_id, payment_method_id, is_favorite, is_hidden, sort_order)
       values ($1, null, $2, $3, $4, $5)
       on conflict on constraint payment_method_preferences_scope_key
       do update set is_favorite = excluded.is_favorite, is_hidden = excluded.is_hidden, sort_order = excluded.sort_order`,
      [p.terminalId, p.formaId, p.favorito, p.escondido, p.ordem],
    );
  }

  /** Apaga as preferências do terminal (as gerais e as do operador da sessão). */
  async apagarPreferencias(terminalId: number, operatorId: number | null): Promise<number> {
    const r = await this.db.query<{ id: number }>(
      `delete from pdv.payment_method_preferences
        where terminal_id = $1 and (operator_id is null or operator_id = $2)
        returning id`,
      [terminalId, operatorId],
    );
    return r.length;
  }

  nfceFormas() {
    return this.db.query<{ code: string; name: string }>(
      `select code, name from pdv.nfce_payment_types where is_active order by code`,
    );
  }

  bancos() {
    return this.db.query<{ code: string; name: string }>(`select code, name from pdv.banks where is_active order by code`);
  }

  contasEmpresa(storeCode: number) {
    return this.db.query<{
      code: number;
      description: string;
      bank_code: string;
      bank_name: string;
      branch: string;
      account: string;
      account_check_digit: string | null;
    }>(
      `select c.code, c.description, c.bank_code, b.name as bank_name, c.branch, c.account, c.account_check_digit
         from pdv.company_bank_accounts c
         join pdv.banks b on b.code = c.bank_code
         join pdv.stores s on s.id = c.store_id
        where c.is_active and s.code = $1
        order by c.code`,
      [storeCode],
    );
  }

  adquirentes() {
    return this.db.query<{ code: string; name: string; is_default: boolean }>(
      `select code, name, is_default from pdv.card_acquirers where is_active order by is_default desc, name`,
    );
  }

  bandeiras(acquirerCode: string) {
    return this.db.query<{ code: number; name: string }>(
      `select b.code, b.name
         from pdv.card_brands b
         join pdv.card_acquirers a on a.id = b.acquirer_id
        where a.code = $1 and a.is_active and b.is_active
        order by b.code`,
      [acquirerCode],
    );
  }

  planos(acquirerCode: string, brandCode: number) {
    return this.db.query<{
      dcp_type: number;
      installments: number;
      fee_percent: number;
      settlement_calc_type: number;
      settlement_days: number;
      account_code: number | null;
    }>(
      `select p.dcp_type, p.installments, p.fee_percent, p.settlement_calc_type, p.settlement_days, c.code as account_code
         from pdv.card_plans p
         join pdv.card_brands b on b.id = p.card_brand_id
         join pdv.card_acquirers a on a.id = b.acquirer_id
         left join pdv.company_bank_accounts c on c.id = p.company_bank_account_id
        where a.code = $1 and b.code = $2 and p.is_active and b.is_active and a.is_active
        order by p.dcp_type, p.installments`,
      [acquirerCode, brandCode],
    );
  }

  ufs() {
    return this.db.query<{ ibge_code: number; abbreviation: string; name: string }>(
      `select ibge_code, abbreviation, name from pdv.states order by abbreviation`,
    );
  }

  cidades(uf: string) {
    return this.db.query<{ ibge_code: number; abbreviation: string; name: string; zip_code: string | null }>(
      `select c.ibge_code, s.abbreviation, c.name, c.zip_code
         from pdv.cities c
         join pdv.states s on s.ibge_code = c.state_code
        where s.abbreviation = $1
        order by c.name`,
      [uf],
    );
  }

  motoboys() {
    return this.db.query<{ code: number; name: string }>(
      `select code, name from pdv.delivery_drivers where is_active order by name`,
    );
  }
}
