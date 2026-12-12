import type { Sql } from "../../../db/db.service";
import type { NcmCadastrado } from "../domain/regras";

/** Código do produto gravado no item (snapshot); vendas anteriores à 0005 só têm o texto. */
const CODIGO_DO_ITEM = `coalesce(si.product_catalog_code, case when si.product_code ~ '^[0-9]{1,9}$' then si.product_code::int end)`;

/** "Hoje" no fuso da loja, no SQL. */
const HOJE = `(now() at time zone 'America/Sao_Paulo')::date`;

export interface VendaDaNfce {
  id: number;
  status: "open" | "closed" | "cancelled";
  cash_session_id: number;
  number: number;
  terminal_id: number;
  terminal_code: number;
  nfce_series: number;
  store_id: number;
}

export interface NfceDocumento {
  id: number;
  sale_id: number;
  store_id: number;
  terminal_id: number;
  model: number;
  series: number;
  number: number;
  access_key: string;
  status: "pending" | "authorized" | "cancelled" | "rejected";
  environment: "production" | "homologation";
  is_simulated: boolean;
  issued_at: Date;
  authorized_at: Date | null;
  sefaz_status_code: number | null;
  sefaz_message: string | null;
  authorization_protocol: string | null;
  total_amount: number;
  icms_total: number;
  recipient_tax_id: string | null;
  recipient_name: string | null;
  print_mode: "full" | "summary" | "email" | "none";
  cancelled_at: Date | null;
}

export interface EmitenteDoBanco {
  tax_id: string;
  state_registration: string | null;
  legal_name: string;
  trade_name: string | null;
  street: string | null;
  street_number: string | null;
  complement: string | null;
  district: string | null;
  city_code: number | null;
  city_name: string | null;
  state_abbreviation: string | null;
  state_code: number | null;
  zip_code: string | null;
  phone: string | null;
  nfce_environment: "production" | "homologation";
}

export interface ItemComNcmPendente {
  n_codigoproduto: number;
  str_codigoproduto: string;
  str_descricao: string;
  str_ncm: string;
  n_totalitem: number;
  n_itemproduto: number;
}

export interface NovaNfce {
  saleId: number;
  storeId: number;
  terminalId: number;
  series: number;
  number: number;
  accessKey: string;
  status: "authorized" | "rejected";
  environment: "production" | "homologation";
  isSimulated: boolean;
  issuedAt: Date;
  authorizedAt: Date | null;
  sefazStatusCode: number;
  sefazMessage: string;
  authorizationProtocol: string | null;
  totalAmount: number;
  icmsTotal: number;
  recipientTaxId: string | null;
  recipientName: string | null;
  recipientEmail: string | null;
  delivery: {
    street: string | null;
    streetNumber: string | null;
    complement: string | null;
    district: string | null;
    cityCode: number | null;
    zipCode: string | null;
  } | null;
  printMode: "full" | "summary" | "email" | "none";
  specialCouponPaymentType: string | null;
  xml: string;
  operatorCode: number;
}

const COLUNAS_NFCE = `
  id, sale_id, store_id, terminal_id, model, series, number, access_key, status, environment, is_simulated,
  issued_at, authorized_at, sefaz_status_code, sefaz_message, authorization_protocol, total_amount, icms_total,
  recipient_tax_id, recipient_name, print_mode, cancelled_at`;

/** SQL do módulo NFC-e. Não decide nada: só lê e grava. */
export class NfceRepository {
  /** Venda pela chave natural, com o terminal da sessão de caixa. `travar` = `for update` na venda. */
  async venda(sql: Sql, cashSessionId: number, saleNumber: number, travar = false): Promise<VendaDaNfce | null> {
    return sql.one<VendaDaNfce>(
      `select s.id, s.status, s.cash_session_id, s.number, t.id as terminal_id, t.code as terminal_code,
              t.nfce_series, t.store_id
         from pdv.sales s
         join pdv.cash_sessions cs on cs.id = s.cash_session_id
         join pdv.terminals t on t.id = cs.terminal_id
        where s.cash_session_id = $1 and s.number = $2
        ${travar ? "for update of s" : ""}`,
      [cashSessionId, saleNumber],
    );
  }

  /** NFC-e pendente ou autorizada da venda (no máximo uma, pelo índice parcial). */
  async nfceValida(sql: Sql, saleId: number): Promise<NfceDocumento | null> {
    return sql.one<NfceDocumento>(
      `select ${COLUNAS_NFCE} from pdv.nfce_documents where sale_id = $1 and status in ('pending', 'authorized')`,
      [saleId],
    );
  }

  /** Última NFC-e da venda, de qualquer situação (para mensagens de erro do cancelamento). */
  async ultimaNfce(sql: Sql, saleId: number, travar = false): Promise<NfceDocumento | null> {
    return sql.one<NfceDocumento>(
      `select ${COLUNAS_NFCE} from pdv.nfce_documents where sale_id = $1 order by id desc limit 1 ${travar ? "for update" : ""}`,
      [saleId],
    );
  }

  /** Validade (YYYY-MM-DD) do certificado ativo da loja, ou null se não houver. */
  async validadeCertificado(sql: Sql, storeId: number): Promise<string | null> {
    const r = await sql.one<{ valid_until: string }>(
      `select to_char(valid_until, 'YYYY-MM-DD') as valid_until
         from pdv.store_certificates where store_id = $1 and is_active`,
      [storeId],
    );
    return r?.valid_until ?? null;
  }

  /**
   * Emitente da NFC-e: o emitente ATIVO de `public.nfce_issuer_config`, pela view `pdv.store_profile`
   * (migração 0005). O PDV tem uma loja só; `pdv.stores` é só âncora. `null` = nenhum emitente ativo.
   */
  async emitente(sql: Sql): Promise<EmitenteDoBanco | null> {
    return sql.one<EmitenteDoBanco>(
      `select tax_id, state_registration, legal_name, trade_name, street, street_number, complement, district,
              city_code, city_name, state_abbreviation, state_code, zip_code, phone, nfce_environment
         from pdv.store_profile`,
    );
  }

  /** Reserva o próximo número da série (trava a linha; cria a sequência se faltar). */
  async reservarNumero(sql: Sql, storeId: number, series: number): Promise<number> {
    const r = await sql.one<{ last_number: number }>(
      `insert into pdv.nfce_number_sequences as seq (store_id, model, series, last_number)
       values ($1, 65, $2, 1)
       on conflict (store_id, model, series) do update set last_number = seq.last_number + 1
       returning last_number`,
      [storeId, series],
    );
    return r!.last_number;
  }

  async inserirNfce(sql: Sql, n: NovaNfce): Promise<NfceDocumento> {
    const r = await sql.one<NfceDocumento>(
      `insert into pdv.nfce_documents (
          sale_id, store_id, terminal_id, model, series, number, access_key, status, environment, is_simulated,
          issued_at, authorized_at, sefaz_status_code, sefaz_message, authorization_protocol, total_amount, icms_total,
          recipient_tax_id, recipient_name, recipient_email, delivery_street, delivery_street_number,
          delivery_complement, delivery_district, delivery_city_code, delivery_zip_code, print_mode,
          special_coupon_payment_type, xml, issued_by_operator_id)
       values ($1, $2, $3, 65, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21,
               $22, $23, $24, $25, $26, $27, $28, (select id from pdv.operators where code = $29))
       returning ${COLUNAS_NFCE}`,
      [
        n.saleId, n.storeId, n.terminalId, n.series, n.number, n.accessKey, n.status, n.environment, n.isSimulated,
        n.issuedAt, n.authorizedAt, n.sefazStatusCode, n.sefazMessage, n.authorizationProtocol, n.totalAmount,
        n.icmsTotal, n.recipientTaxId, n.recipientName, n.recipientEmail, n.delivery?.street ?? null,
        n.delivery?.streetNumber ?? null, n.delivery?.complement ?? null, n.delivery?.district ?? null,
        n.delivery?.cityCode ?? null, n.delivery?.zipCode ?? null, n.printMode, n.specialCouponPaymentType, n.xml,
        n.operatorCode,
      ],
    );
    return r!;
  }

  async registrarImpressao(sql: Sql, nfceId: number, modo: "full" | "summary"): Promise<void> {
    await sql.query(`update pdv.nfce_documents set print_mode = $2 where id = $1`, [nfceId, modo]);
  }

  async registrarCancelamento(
    sql: Sql,
    p: { nfceId: number; cancelledAt: Date; reason: string; protocol: string | null; xml: string; statusCode: number; message: string; operatorCode: number },
  ): Promise<void> {
    await sql.query(
      `update pdv.nfce_documents
          set status = 'cancelled', cancelled_at = $2, cancel_reason = $3, cancel_protocol = $4, cancel_xml = $5,
              sefaz_status_code = $6, sefaz_message = $7,
              cancelled_by_operator_id = (select id from pdv.operators where code = $8)
        where id = $1`,
      [p.nfceId, p.cancelledAt, p.reason, p.protocol, p.xml, p.statusCode, p.message, p.operatorCode],
    );
  }

  /** Município do endereço de entrega (nome e UF), se o código IBGE existir. */
  async cidade(sql: Sql, ibgeCode: number): Promise<{ name: string; uf: string } | null> {
    return sql.one<{ name: string; uf: string }>(
      `select c.name, uf.abbreviation as uf from pdv.cities c join pdv.states uf on uf.ibge_code = c.state_code
        where c.ibge_code = $1`,
      [ibgeCode],
    );
  }

  /** Descrição do tPag (para o DANFE). */
  async nomesTPag(sql: Sql): Promise<Map<string, string>> {
    const r = await sql.query<{ code: string; name: string }>(`select code, name from pdv.nfce_payment_types`);
    return new Map(r.map((x) => [x.code, x.name]));
  }

  // ------------------------------------------------------------------------------------------
  // NCM

  /** Itens não estornados da venda com NCM vazio, fora da tabela ou fora de vigência hoje (NCM do snapshot). */
  async itensComNcmPendente(sql: Sql, saleId: number): Promise<ItemComNcmPendente[]> {
    return sql.query<ItemComNcmPendente>(
      `select ${CODIGO_DO_ITEM} as n_codigoproduto, si.product_code as str_codigoproduto, si.description as str_descricao,
              coalesce(si.ncm, '') as str_ncm, si.total_net as n_totalitem, si.line_number as n_itemproduto
         from pdv.sale_items si
         left join pdv.ncm_codes n on n.code = si.ncm
        where si.sale_id = $1 and not si.is_voided
          and (si.ncm is null or n.code is null or not n.is_active
               or (n.valid_from is not null and n.valid_from > ${HOJE})
               or (n.valid_until is not null and n.valid_until < ${HOJE}))
        order by si.line_number`,
      [saleId],
    );
  }

  async ncm(sql: Sql, code: string): Promise<NcmCadastrado | null> {
    return sql.one<NcmCadastrado>(
      `select code, description, is_active, to_char(valid_from, 'YYYY-MM-DD') as valid_from,
              to_char(valid_until, 'YYYY-MM-DD') as valid_until
         from pdv.ncm_codes where code = $1`,
      [code],
    );
  }

  /**
   * Corrige o NCM SÓ no snapshot do item da venda (o cadastro é de public, mantido pelo ERP — o PDV
   * não grava lá). Devolve quantas linhas mudaram (0 = o item não é desse produto/venda).
   */
  async atualizarNcmItem(sql: Sql, p: { saleId: number; lineNumber: number; productCode: number; ncm: string }): Promise<number> {
    const r = await sql.query<{ id: number }>(
      `update pdv.sale_items si set ncm = $4
        where si.sale_id = $1 and si.line_number = $2 and ${CODIGO_DO_ITEM} = $3
        returning si.id`,
      [p.saleId, p.lineNumber, p.productCode, p.ncm],
    );
    return r.length;
  }
}
