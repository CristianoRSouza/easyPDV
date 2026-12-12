import { Pool, types } from "pg";
import { DbService } from "../db/db.service";

types.setTypeParser(types.builtins.NUMERIC, (v) => (v === null ? null : Number(v)));
types.setTypeParser(types.builtins.INT8, (v) => (v === null ? null : Number(v)));

try {
  process.loadEnvFile(".env");
} catch {}

/**
 * DbService apontado para o banco de testes `easypdv_test` (crie com `npm run db:test`).
 * Recusa qualquer banco cujo nome não tenha "test" — os testes gravam de verdade.
 */
export function dbDeTeste(): DbService {
  const url = process.env.TEST_DATABASE_URL ?? "postgres://easyfood-user:easyfood@localhost:5433/easypdv_test";
  if (!/test/i.test(new URL(url).pathname)) throw new Error(`TEST_DATABASE_URL não parece banco de teste: ${url}`);
  const pool = new Pool({ connectionString: url, max: 4, options: "-c search_path=pdv,public -c timezone=America/Sao_Paulo" });
  return new DbService(pool);
}

/** Sessão de operador para testes (operador 1 do seed, terminal informado). */
export function sessaoDeTeste(terminalId = 7, operatorId = 1) {
  return { operatorId, operatorName: "MARIA OLIVEIRA", terminalId, storeId: 1 };
}
