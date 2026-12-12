import { Injectable } from "@nestjs/common";
import { DbService, type Sql } from "../../../db/db.service";

const HOJE_SP = `(now() at time zone 'America/Sao_Paulo')::date`;

export interface SessaoAbertaRow {
  id: number;
  business_date: string; // YYYY-MM-DD
  hoje: string; // YYYY-MM-DD em America/Sao_Paulo
}

/** Sessões de caixa (`pdv.cash_sessions`) e movimentos (`pdv.cash_movements`). */
@Injectable()
export class CaixaRepositorio {
  constructor(private readonly db: DbService) {}

  hoje(sql: Sql = this.db): Promise<{ hoje: string; data_hora: string } | null> {
    return sql.one(
      `select to_char(${HOJE_SP}, 'YYYY-MM-DD') as hoje,
              to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI:SS') as data_hora`,
    );
  }

  /** A sessão `open` do terminal (há no máximo uma: índice único parcial). */
  sessaoAberta(terminalId: number, sql: Sql = this.db, travar = false): Promise<SessaoAbertaRow | null> {
    return sql.one<SessaoAbertaRow>(
      `select id, to_char(business_date, 'YYYY-MM-DD') as business_date, to_char(${HOJE_SP}, 'YYYY-MM-DD') as hoje
         from pdv.cash_sessions
        where terminal_id = $1 and status = 'open'${travar ? " for update" : ""}`,
      [terminalId],
    );
  }

  async expirar(id: number, sql: Sql): Promise<void> {
    await sql.query(`update pdv.cash_sessions set status = 'expired', closed_at = now() where id = $1 and status = 'open'`, [id]);
  }

  abrir(
    sql: Sql,
    p: { terminalId: number; operatorId: number; suprimentoReais: number },
  ): Promise<{ id: number; data: string; hora: string } | null> {
    return sql.one(
      `insert into pdv.cash_sessions (terminal_id, operator_id, opening_float)
       values ($1, $2, $3)
       returning id,
                 to_char(business_date, 'YYYY-MM-DD') as data,
                 to_char(opened_at at time zone 'America/Sao_Paulo', 'HH24:MI:SS') as hora`,
      [p.terminalId, p.operatorId, p.suprimentoReais],
    );
  }

  async registrarSuprimentoInicial(sql: Sql, p: { cashSessionId: number; operatorId: number; valorReais: number }): Promise<void> {
    await sql.query(
      `insert into pdv.cash_movements (cash_session_id, kind, amount, operator_id, notes)
       values ($1, 'opening_float', $2, $3, 'Suprimento inicial')`,
      [p.cashSessionId, p.valorReais, p.operatorId],
    );
  }

  /** Próximo `n_controlecaixa` sem consumir a sequência da identity (só para exibição). */
  async proximoId(): Promise<number> {
    const r = await this.db.one<{ proximo: number }>(
      // pg_sequences.last_value é nulo enquanto a sequência nunca foi usada.
      `select coalesce(s.last_value, s.start_value - 1) + 1 as proximo
         from pg_sequences s
        where s.schemaname = 'pdv' and s.sequencename = (
          select split_part(pg_get_serial_sequence('pdv.cash_sessions', 'id'), '.', 2))`,
    );
    return r?.proximo ?? 1;
  }

  /** Saldo final do último caixa fechado do terminal (0 se nunca houve). */
  async saldoAnterior(terminalId: number): Promise<number> {
    const r = await this.db.one<{ saldo: number | null }>(
      `select closing_amount as saldo from pdv.cash_sessions
        where terminal_id = $1 and status = 'closed' and closing_amount is not null
        order by closed_at desc limit 1`,
      [terminalId],
    );
    return r?.saldo ?? 0;
  }
}
