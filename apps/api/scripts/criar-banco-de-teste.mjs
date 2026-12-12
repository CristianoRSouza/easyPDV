// Cria o banco de testes (se não existir) no mesmo Postgres e aplica migrações + seeds nele.
// Banco: TEST_DATABASE_URL (padrão postgres://easyfood-user:easyfood@localhost:5433/easypdv_test).
// Uso:  npm run db:test            — cria se faltar e aplica o que estiver pendente
//       npm run db:test -- --recriar — apaga o schema pdv (e o stub de public) do banco de testes e refaz tudo
// Nunca toca no banco de desenvolvimento: o DATABASE_URL do filho é sempre o de teste.
//
// Ordem (o PDV lê produtos/emitente de `public` desde a migração 0005 — docs/decisoes.md item 12):
//   1. db/test-support/public-stub.sql  — tabelas de public/ecb_sync que o PDV lê (só se faltarem)
//   2. migrações do pdv
//   3. db/test-support/public-test-data.sql — produtos, unidades e emitente de teste em public
//   4. seeds do pdv
// O stub e os dados existem SÓ no banco de teste; no dev e na loja essas tabelas são do EasyFood.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

try {
  process.loadEnvFile(join(import.meta.dirname, "..", ".env"));
} catch {}

const urlTeste = process.env.TEST_DATABASE_URL ?? "postgres://easyfood-user:easyfood@localhost:5433/easypdv_test";
const alvo = new URL(urlTeste);
const nomeBanco = decodeURIComponent(alvo.pathname.replace(/^\//, ""));
if (!/^[a-z0-9_]+$/.test(nomeBanco) || !nomeBanco.includes("test")) {
  console.error(`Nome de banco de teste suspeito: "${nomeBanco}". Use um nome com "test" (ex.: easypdv_test).`);
  process.exit(1);
}

// 1. Cria o database conectando no banco de manutenção "postgres" do mesmo servidor.
const urlAdmin = new URL(urlTeste);
urlAdmin.pathname = "/postgres";
const admin = new pg.Client({ connectionString: urlAdmin.toString() });
await admin.connect();
try {
  const existe = (await admin.query("select 1 from pg_database where datname = $1", [nomeBanco])).rowCount > 0;
  if (!existe) {
    await admin.query(`create database "${nomeBanco}"`);
    console.log(`database criado: ${nomeBanco}`);
  } else {
    console.log(`database já existe: ${nomeBanco}`);
  }
} finally {
  await admin.end();
}

const suporte = (nome) => readFileSync(join(import.meta.dirname, "..", "db", "test-support", nome), "utf8");

/** Roda um arquivo SQL do test-support numa transação. */
async function aplicar(nome) {
  const cli = new pg.Client({ connectionString: urlTeste });
  await cli.connect();
  try {
    await cli.query("begin");
    await cli.query(suporte(nome));
    await cli.query("commit");
    console.log(`aplicado: test-support/${nome}`);
  } catch (e) {
    await cli.query("rollback").catch(() => {});
    throw new Error(`test-support/${nome}: ${e.message}`);
  } finally {
    await cli.end();
  }
}

function migrar(comSeed) {
  const r = spawnSync(process.execPath, [join(import.meta.dirname, "migrate.mjs"), ...(comSeed ? ["--seed"] : [])], {
    cwd: join(import.meta.dirname, ".."),
    env: { ...process.env, DATABASE_URL: urlTeste },
    stdio: "inherit",
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

// 2. Com --recriar, zera o schema pdv e o stub de public do banco de teste.
{
  const cli = new pg.Client({ connectionString: urlTeste });
  await cli.connect();
  try {
    if (process.argv.includes("--recriar")) {
      await cli.query("drop schema if exists pdv cascade");
      await cli.query(
        `drop table if exists public.product_fiscal, public.products, public.units, public.nfce_issuer_config cascade;
         drop schema if exists ecb_sync cascade`,
      );
      console.log("schema pdv e stub de public do banco de teste apagados.");
    }
    // 3. Stub de public (só se o banco de teste ainda não tem as tabelas).
    const temPublic = (await cli.query("select to_regclass('public.products') is not null as ok")).rows[0].ok;
    if (!temPublic) await aplicar("public-stub.sql");
  } finally {
    await cli.end();
  }
}

// 4. Migrações, dados de teste em public, seeds (mesmo executor, checksum em pdv.schema_migrations).
migrar(false);
await aplicar("public-test-data.sql");
migrar(true);
process.exit(0);
