import { Injectable } from "@nestjs/common";
import type { Sql } from "../../../db/db.service";

export interface ConfiguracaoTefRow {
  terminal_id: number;
  terminal_code: number;
  store_code: number;
  /** CNPJ do emitente ativo (`pdv.store_profile`); `null` sem emitente. */
  cnpj: string | null;
  solution_title: string;
  tef_model: string | null;
  access_token: string;
  activation_code: string;
  application_name: string;
  application_version: string;
  contactless: boolean;
  approved_message: string | null;
  declined_message: string | null;
  initialization_message: string | null;
  processing_message: string | null;
}

export interface TransacaoTefRow {
  id: number;
  terminal_id: number;
  sale_id: number | null;
  sale_payment_id: number | null;
  nsu: string;
  status: string;
  amount: number;
  payload: unknown;
}

export interface VendaDoPagamentoRow {
  sale_id: number;
  status: string;
  number: number;
  line_number: number;
  receivable_code: string | null;
}

/** SQL de `pdv.tef_settings`, `pdv.tef_transactions` e `pdv.tef_events`. Não decide nada. */
@Injectable()
export class TefRepository {
  /**
   * Configuração Aditum do terminal (ou a da loja, quando o terminal não tem uma própria). O CNPJ é o
   * do emitente ativo de public (`pdv.store_profile`, migração 0005); `null` se não houver emitente.
   */
  configuracao(sql: Sql, codigoLoja: number, codigoTerminal: number): Promise<ConfiguracaoTefRow | null> {
    return sql.one<ConfiguracaoTefRow>(
      `select t.id as terminal_id, t.code as terminal_code, s.code as store_code,
              (select sp.tax_id from pdv.store_profile sp) as cnpj,
              ts.solution_title, ts.tef_model, ts.access_token, ts.activation_code, ts.application_name,
              ts.application_version, ts.contactless, ts.approved_message, ts.declined_message,
              ts.initialization_message, ts.processing_message
         from pdv.stores s
         join pdv.terminals t on t.store_id = s.id and t.code = $2
         join pdv.tef_settings ts on ts.store_id = s.id and (ts.terminal_id = t.id or ts.terminal_id is null) and ts.is_active
        where s.code = $1
        order by ts.terminal_id nulls last
        limit 1`,
      [codigoLoja, codigoTerminal],
    );
  }

  /** Grava a autorização; no conflito (terminal, nsu) não faz nada e devolve null. */
  async inserirAutorizacao(
    sql: Sql,
    p: {
      terminalId: number;
      storeId: number;
      cashSessionId: number | null;
      saleId: number | null;
      nsu: string;
      authorization: string | null;
      brand: string | null;
      acquirerName: string | null;
      type: string;
      installments: number;
      amount: number;
      origin: string;
      payload: unknown;
      operatorId: number;
      status?: "approved" | "cancelled";
      cancelPayload?: unknown;
    },
  ): Promise<number | null> {
    const cancelada = p.status === "cancelled";
    const r = await sql.one<{ id: number }>(
      `insert into pdv.tef_transactions (terminal_id, store_id, cash_session_id, sale_id, nsu, authorization_code, brand,
                                         acquirer_name, transaction_type, installments, amount, origin, status, payload,
                                         cancel_payload, approved_at, cancelled_at, operator_id)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::jsonb, $15::jsonb, now(),
               case when $16 then now() end, $17)
       on conflict (terminal_id, nsu) do nothing
       returning id`,
      [
        p.terminalId,
        p.storeId,
        p.cashSessionId,
        p.saleId,
        p.nsu,
        p.authorization,
        p.brand,
        p.acquirerName,
        p.type,
        p.installments,
        p.amount,
        p.origin,
        p.status ?? "approved",
        JSON.stringify(p.payload ?? {}),
        p.cancelPayload === undefined ? null : JSON.stringify(p.cancelPayload),
        cancelada,
        p.operatorId,
      ],
    );
    return r?.id ?? null;
  }

  transacao(sql: Sql, terminalId: number, nsu: string, travar = false): Promise<TransacaoTefRow | null> {
    return sql.one<TransacaoTefRow>(
      `select id, terminal_id, sale_id, sale_payment_id, nsu, status, amount, payload
         from pdv.tef_transactions where terminal_id = $1 and nsu = $2 ${travar ? "for update" : ""}`,
      [terminalId, nsu],
    );
  }

  /** Última transação com o NSU em qualquer terminal (reimpressão a partir do administrativo). */
  transacaoPorNsu(sql: Sql, nsu: string): Promise<TransacaoTefRow | null> {
    return sql.one<TransacaoTefRow>(
      `select id, terminal_id, sale_id, sale_payment_id, nsu, status, amount, payload
         from pdv.tef_transactions where nsu = $1 order by id desc limit 1`,
      [nsu],
    );
  }

  /** Venda dona do lançamento, travada (mesma ordem de trava do finalizar: venda antes da transação TEF). */
  vendaDoPagamento(sql: Sql, paymentId: number): Promise<VendaDoPagamentoRow | null> {
    return sql.one(
      `select s.id as sale_id, s.status, s.number, sp.line_number, sp.receivable_code
         from pdv.sale_payments sp join pdv.sales s on s.id = sp.sale_id
        where sp.id = $1
        for update of s`,
      [paymentId],
    );
  }

  async vincular(sql: Sql, id: number, p: { paymentId: number; saleId: number; cashSessionId: number }): Promise<void> {
    await sql.query(
      `update pdv.tef_transactions set sale_payment_id = $2, sale_id = $3, cash_session_id = $4 where id = $1`,
      [id, p.paymentId, p.saleId, p.cashSessionId],
    );
  }

  async marcarStatus(sql: Sql, id: number, status: "approved" | "cancelled" | "reversed", cancelPayload?: unknown): Promise<void> {
    await sql.query(
      `update pdv.tef_transactions
          set status = $2,
              cancelled_at = case when $2 in ('cancelled', 'reversed') then coalesce(cancelled_at, now()) else null end,
              cancel_payload = coalesce($3::jsonb, cancel_payload)
        where id = $1`,
      [id, status, cancelPayload === undefined ? null : JSON.stringify(cancelPayload)],
    );
  }

  async inserirEvento(
    sql: Sql,
    p: { terminalId: number; transactionId: number | null; nsu: string | null; type: string; success: boolean; payload: unknown; operatorId: number | null },
  ): Promise<number> {
    const r = await sql.one<{ id: number }>(
      `insert into pdv.tef_events (terminal_id, tef_transaction_id, nsu, event_type, success, payload, operator_id)
       values ($1, $2, $3, $4, $5, $6::jsonb, $7) returning id`,
      [p.terminalId, p.transactionId, p.nsu, p.type, p.success, p.payload === undefined ? null : JSON.stringify(p.payload), p.operatorId],
    );
    return r!.id;
  }
}
