import { Injectable } from "@nestjs/common";
import { DbService, type Sql } from "../../../db/db.service";
import type { Liberacao } from "../domain/liberacao";

export interface OperacaoProtegidaRow {
  id: number;
  code: number;
  name: string;
  requires_password: boolean;
  double_release: boolean;
  level_code: number;
  level_description: string;
  level_rank: number;
}

const SELECT_LIBERACAO = `
  select r.id, r.stage, r.first_stage_authorization_id, po.code as operation_code, po.double_release,
         t.code as terminal_code, r.sale_id, r.authorized_by_operator_id,
         a.skip_double_release as authorizer_skips_double, r.used_at,
         exists (select 1 from pdv.release_authorizations r2 where r2.first_stage_authorization_id = r.id) as has_second_stage
    from pdv.release_authorizations r
    join pdv.protected_operations po on po.id = r.protected_operation_id
    join pdv.terminals t on t.id = r.terminal_id
    join pdv.operators a on a.id = r.authorized_by_operator_id`;

/** Operações protegidas e o log de liberações (`pdv.release_authorizations`). */
@Injectable()
export class LiberacaoRepositorio {
  constructor(private readonly db: DbService) {}

  operacao(code: number, sql: Sql = this.db): Promise<OperacaoProtegidaRow | null> {
    return sql.one<OperacaoProtegidaRow>(
      `select po.id, po.code, po.name, po.requires_password, po.double_release,
              al.code as level_code, al.description as level_description, al.rank as level_rank
         from pdv.protected_operations po
         join pdv.access_levels al on al.id = po.required_access_level_id
        where po.code = $1`,
      [code],
    );
  }

  porId(id: number, sql: Sql, travar = false): Promise<Liberacao | null> {
    return sql.one<Liberacao>(`${SELECT_LIBERACAO} where r.id = $1${travar ? " for update of r" : ""}`, [id]);
  }

  /**
   * Etapa 1 pendente mais recente (até 10 min) do mesmo terminal, operação e solicitante — para a
   * etapa 2 do front legado, que não manda o `id_liberacao` da etapa 1.
   */
  ultimaEtapa1Pendente(sql: Sql, p: { terminalId: number; operacaoId: number; solicitanteId: number }): Promise<Liberacao | null> {
    return sql.one<Liberacao>(
      `${SELECT_LIBERACAO}
        where r.terminal_id = $1 and r.protected_operation_id = $2 and r.requested_by_operator_id = $3
          and r.stage = 1 and r.used_at is null and r.created_at > now() - interval '10 minutes'
          and not exists (select 1 from pdv.release_authorizations r2 where r2.first_stage_authorization_id = r.id)
        order by r.id desc limit 1
        for update of r`,
      [p.terminalId, p.operacaoId, p.solicitanteId],
    );
  }

  async inserir(
    sql: Sql,
    p: {
      operacaoId: number;
      terminalId: number;
      cashSessionId: number | null;
      saleId: number | null;
      solicitanteId: number;
      autorizadorId: number;
      etapa: 1 | 2;
      etapa1Id: number | null;
      observacao: string;
    },
  ): Promise<number> {
    const r = await sql.one<{ id: number }>(
      `insert into pdv.release_authorizations
         (protected_operation_id, terminal_id, cash_session_id, sale_id, requested_by_operator_id,
          authorized_by_operator_id, stage, first_stage_authorization_id, notes)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       returning id`,
      [p.operacaoId, p.terminalId, p.cashSessionId, p.saleId, p.solicitanteId, p.autorizadorId, p.etapa, p.etapa1Id, p.observacao || null],
    );
    return r!.id;
  }

  /** Marca como usadas (a etapa 2 e a sua etapa 1) e preenche caixa/venda se faltarem. */
  async marcarUsadas(sql: Sql, ids: number[], p: { cashSessionId?: number | null; saleId?: number | null }): Promise<void> {
    await sql.query(
      `update pdv.release_authorizations
          set used_at = now(),
              cash_session_id = coalesce(cash_session_id, $2),
              sale_id = coalesce(sale_id, $3)
        where id = any($1::bigint[])`,
      [ids, p.cashSessionId ?? null, p.saleId ?? null],
    );
  }

  /** Resolve `n_controlecaixa`/`n_codigocupom` para os ids (nulos se não existirem). */
  async vendaDoCupom(sql: Sql, cashSessionId?: number, numero?: number): Promise<{ cashSessionId: number | null; saleId: number | null }> {
    if (!cashSessionId) return { cashSessionId: null, saleId: null };
    const r = await sql.one<{ cs: number | null; sale: number | null }>(
      `select (select id from pdv.cash_sessions where id = $1) as cs,
              (select id from pdv.sales where cash_session_id = $1 and number = $2) as sale`,
      [cashSessionId, numero ?? null],
    );
    return { cashSessionId: r?.cs ?? null, saleId: r?.sale ?? null };
  }
}
