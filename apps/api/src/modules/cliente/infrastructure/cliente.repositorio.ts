import { Injectable } from "@nestjs/common";
import { DbService } from "../../../db/db.service";
import { padraoContem, type FiltrosConsulta } from "../domain/cliente";

export interface ClienteComEnderecoRow {
  code: string;
  legal_name: string;
  trade_name: string | null;
  person_type: string;
  tax_id: string | null;
  street: string | null;
  street_number: string | null;
  district: string | null;
  complement: string | null;
  zip_code: string | null;
  city_code: number | null;
  city_name: string | null;
  state: string | null;
}

export interface ClienteConsultaRow extends ClienteComEnderecoRow {
  state_registration: string | null;
  status: string;
  credit_limit: number;
  credit_status: string;
  cash_discount_percent: number;
  term_discount_percent: number;
  notes: string | null;
  customer_since: string;
  fone1: string | null;
  fone2: string | null;
  fone3: string | null;
}

const ENDERECO = `a.street, a.street_number, a.district, a.complement, a.zip_code, a.city_code,
       ci.name as city_name, st.abbreviation as state`;

/** Endereço padrão (ou o primeiro não excluído) do cliente `c`. */
const ENDERECO_PADRAO = `left join lateral (
         select * from pdv.customer_addresses x
          where x.customer_id = c.id and x.deleted_at is null
          order by x.is_default desc, x.id limit 1) a on true
       left join pdv.cities ci on ci.ibge_code = a.city_code
       left join pdv.states st on st.ibge_code = ci.state_code`;

@Injectable()
export class ClienteRepositorio {
  constructor(private readonly db: DbService) {}

  porDocumento(doc: string) {
    return this.db.one<ClienteComEnderecoRow>(
      `select c.code, c.legal_name, c.trade_name, c.person_type, c.tax_id, ${ENDERECO}
         from pdv.customers c
         ${ENDERECO_PADRAO}
        where c.tax_id = $1 and c.deleted_at is null
        order by c.status = 'active' desc, c.id
        limit 1`,
      [doc],
    );
  }

  /**
   * Um item por (cliente, endereço): o telefone pode estar no cadastro do cliente (todos os
   * endereços dele entram) ou só num endereço de entrega (só esse entra).
   */
  porTelefone(telefone: string) {
    return this.db.query<ClienteComEnderecoRow>(
      `select c.code, c.legal_name, c.trade_name, c.person_type, c.tax_id, ${ENDERECO}
         from pdv.customers c
         left join pdv.customer_addresses a on a.customer_id = c.id and a.deleted_at is null
         left join pdv.cities ci on ci.ibge_code = a.city_code
         left join pdv.states st on st.ibge_code = ci.state_code
        where c.deleted_at is null and not c.is_final_consumer
          and (exists (select 1 from pdv.customer_phones p where p.customer_id = c.id and p.phone = $1)
               or a.phone = $1)
        order by c.legal_name, c.code, a.is_default desc nulls last, a.id`,
      [telefone],
    );
  }

  consultar(f: FiltrosConsulta, limite = 200) {
    const valores: unknown[] = [];
    const onde: string[] = [];
    const p = (v: unknown) => {
      valores.push(v);
      return `$${valores.length}`;
    };
    if (f.ativo !== null) onde.push(`c.status = ${p(f.ativo ? "active" : "inactive")}`);
    if (f.excluido === true) onde.push(`c.deleted_at is not null`);
    if (f.excluido === false) onde.push(`c.deleted_at is null`);
    if (f.textoNome) {
      const x = p(padraoContem(f.textoNome));
      onde.push(`(c.legal_name ilike ${x} or c.trade_name ilike ${x})`);
    }
    if (f.razaoSocial) onde.push(`c.legal_name ilike ${p(padraoContem(f.razaoSocial))}`);
    if (f.nomeCliente) {
      const x = p(padraoContem(f.nomeCliente));
      onde.push(`(c.trade_name ilike ${x} or c.legal_name ilike ${x})`);
    }
    if (f.palavraChave) {
      const x = p(padraoContem(f.palavraChave));
      onde.push(`(c.legal_name ilike ${x} or c.trade_name ilike ${x} or c.notes ilike ${x} or c.code ilike ${x} or c.email ilike ${x})`);
    }
    if (f.documento) onde.push(`c.tax_id = ${p(f.documento)}`);
    if (f.codigoCliente) onde.push(`c.code = ${p(f.codigoCliente)}`);
    if (f.codigoInterno) onde.push(`c.id::text = ${p(f.codigoInterno)}`);
    if (f.telefone) {
      const x = p(f.telefone);
      onde.push(`(exists (select 1 from pdv.customer_phones ph where ph.customer_id = c.id and ph.phone = ${x})
                  or exists (select 1 from pdv.customer_addresses ad where ad.customer_id = c.id and ad.deleted_at is null and ad.phone = ${x}))`);
    }
    const limiteP = p(limite);
    return this.db.query<ClienteConsultaRow>(
      `select c.code, c.legal_name, c.trade_name, c.person_type, c.tax_id, c.state_registration, c.status,
              c.credit_limit, c.credit_status, c.cash_discount_percent, c.term_discount_percent, c.notes,
              to_char(c.customer_since, 'YYYY-MM-DD') as customer_since,
              (select phone from pdv.customer_phones where customer_id = c.id and position = 1) as fone1,
              (select phone from pdv.customer_phones where customer_id = c.id and position = 2) as fone2,
              (select phone from pdv.customer_phones where customer_id = c.id and position = 3) as fone3,
              ${ENDERECO}
         from pdv.customers c
         ${ENDERECO_PADRAO}
        ${onde.length ? `where ${onde.join(" and ")}` : ""}
        order by c.legal_name, c.code
        limit ${limiteP}`,
      valores,
    );
  }

  contasDoCliente(customerCode: string) {
    return this.db.query<{
      id: number;
      account_code: string;
      branch: string;
      branch_check_digit: string | null;
      account: string;
      account_check_digit: string | null;
      bank_code: string;
      bank_name: string;
      clearing_code: string;
      c1: string | null;
    }>(
      `select a.id, a.account_code, a.branch, a.branch_check_digit, a.account, a.account_check_digit,
              a.bank_code, b.name as bank_name, a.clearing_code, a.c1
         from pdv.customer_bank_accounts a
         join pdv.customers c on c.id = a.customer_id
         join pdv.banks b on b.code = a.bank_code
        where c.code = $1 and a.deleted_at is null
        order by a.id`,
      [customerCode],
    );
  }

  /** Exclusão lógica. Devolve quantas linhas mudaram (0 = não existe ou já excluída). */
  async excluirConta(accountCode: string): Promise<number> {
    const r = await this.db.query<{ id: number }>(
      `update pdv.customer_bank_accounts set deleted_at = now()
        where account_code = $1 and deleted_at is null
        returning id`,
      [accountCode],
    );
    return r.length;
  }
}
