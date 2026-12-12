/**
 * Dados próprios dos testes do API-1 no banco `easypdv_test`. Faixa EXCLUSIVA: terminais e
 * operadores com código 100–199 (outros agentes testam no mesmo banco ao mesmo tempo).
 * Só usado por arquivos `*.test.ts`.
 */
import type { DbService } from "../../db/db.service";

export async function garantirTerminal(db: DbService, code: number, ativo = true): Promise<number> {
  if (code < 100 || code > 199) throw new Error(`Terminal de teste fora da faixa do API-1: ${code}`);
  const r = await db.one<{ id: number }>(
    `insert into pdv.terminals (store_id, code, name, nfce_series)
     select s.id, $1, $2, $1 from pdv.stores s where s.code = 1
     on conflict (code) do update set is_active = excluded.is_active
     returning id`,
    [code, `TESTE API1 ${code}`],
  );
  await db.query(`update pdv.terminals set is_active = $2 where code = $1`, [code, ativo]);
  return r!.id;
}

/** Operador de teste (nível pelo código do access_level: 1 operador, 5 supervisor, 9 gerente). */
export async function garantirOperador(
  db: DbService,
  p: { code: number; nome: string; senha: string; nivel: number; ativo?: boolean; dispensaDupla?: boolean },
): Promise<number> {
  if (p.code < 100 || p.code > 199) throw new Error(`Operador de teste fora da faixa do API-1: ${p.code}`);
  const r = await db.one<{ id: number }>(
    `insert into pdv.operators (code, name, password_hash, access_level_id, is_active, skip_double_release)
     select $1, $2, crypt($3, gen_salt('bf', 4)), al.id, $5, $6 from pdv.access_levels al where al.code = $4
     on conflict (code) do update
       set name = excluded.name, password_hash = excluded.password_hash, access_level_id = excluded.access_level_id,
           is_active = excluded.is_active, skip_double_release = excluded.skip_double_release
     returning id`,
    [p.code, p.nome, p.senha, p.nivel, p.ativo ?? true, p.dispensaDupla ?? false],
  );
  return r!.id;
}

/** Apaga caixas, movimentos e liberações de um terminal de teste (nenhuma venda usa a faixa 1xx). */
export async function limparTerminal(db: DbService, code: number): Promise<void> {
  if (code < 100 || code > 199) throw new Error(`Terminal de teste fora da faixa do API-1: ${code}`);
  await db.query(
    `delete from pdv.release_authorizations where terminal_id = (select id from pdv.terminals where code = $1)`,
    [code],
  );
  await db.query(
    `delete from pdv.cash_movements where cash_session_id in
       (select cs.id from pdv.cash_sessions cs join pdv.terminals t on t.id = cs.terminal_id where t.code = $1)`,
    [code],
  );
  await db.query(
    `delete from pdv.cash_sessions where terminal_id = (select id from pdv.terminals where code = $1)`,
    [code],
  );
  await db.query(
    `delete from pdv.payment_method_preferences where terminal_id = (select id from pdv.terminals where code = $1)`,
    [code],
  );
}
