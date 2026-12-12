import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { Pool, type PoolClient, type QueryResultRow } from "pg";

/** Executor de SQL comum ao pool e à transação: repositórios recebem um destes. */
export interface Sql {
  query<T extends QueryResultRow = QueryResultRow>(texto: string, valores?: unknown[]): Promise<T[]>;
  one<T extends QueryResultRow = QueryResultRow>(texto: string, valores?: unknown[]): Promise<T | null>;
}

function executor(alvo: Pool | PoolClient): Sql {
  return {
    async query(texto, valores) {
      return (await alvo.query(texto, valores as unknown[])).rows;
    },
    async one(texto, valores) {
      return (await alvo.query(texto, valores as unknown[])).rows[0] ?? null;
    },
  };
}

@Injectable()
export class DbService implements OnModuleDestroy, Sql {
  private readonly sql: Sql;

  constructor(private readonly pool: Pool) {
    this.sql = executor(pool);
  }

  query<T extends QueryResultRow = QueryResultRow>(texto: string, valores?: unknown[]) {
    return this.sql.query<T>(texto, valores);
  }

  one<T extends QueryResultRow = QueryResultRow>(texto: string, valores?: unknown[]) {
    return this.sql.one<T>(texto, valores);
  }

  /** Roda `fn` numa transação. Qualquer erro faz rollback e é relançado. */
  async transaction<T>(fn: (tx: Sql) => Promise<T>): Promise<T> {
    const cliente = await this.pool.connect();
    try {
      await cliente.query("BEGIN");
      const r = await fn(executor(cliente));
      await cliente.query("COMMIT");
      return r;
    } catch (e) {
      await cliente.query("ROLLBACK").catch(() => undefined);
      throw e;
    } finally {
      cliente.release();
    }
  }

  async onModuleDestroy() {
    await this.pool.end();
  }
}
