// Aplica as migrações SQL de db/migrations (em ordem, uma transação por arquivo) e, com --seed,
// os arquivos de db/seeds. Guarda o que já rodou em pdv.schema_migrations com o hash do arquivo:
// migração aplicada é imutável — se o arquivo mudou depois, o script para e avisa.
// Uso: npm run db:migrate   |   npm run db:seed
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

try {
  process.loadEnvFile(".env");
} catch {}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL não definida (crie apps/api/.env a partir do .env.example).");
  process.exit(1);
}

const pasta = (nome) => join(import.meta.dirname, "..", "db", nome);
const arquivos = (nome) => readdirSync(pasta(nome)).filter((f) => f.endsWith(".sql")).sort();
const hash = (t) => createHash("sha256").update(t).digest("hex");

const cli = new pg.Client({ connectionString: url });
await cli.connect();
try {
  await cli.query(`create schema if not exists pdv;
    create table if not exists pdv.schema_migrations (
      file_name text primary key, checksum text not null, applied_at timestamptz not null default now())`);
  const feitas = new Map((await cli.query("select file_name, checksum from pdv.schema_migrations")).rows.map((r) => [r.file_name, r.checksum]));

  const rodar = async (tipo, nome) => {
    const sql = readFileSync(join(pasta(tipo), nome), "utf8");
    const chave = `${tipo}/${nome}`;
    if (feitas.has(chave)) {
      if (feitas.get(chave) !== hash(sql)) throw new Error(`${chave} foi alterado depois de aplicado. Crie um arquivo novo em vez de editar.`);
      return;
    }
    await cli.query("begin");
    try {
      await cli.query(sql);
      await cli.query("insert into pdv.schema_migrations (file_name, checksum) values ($1, $2)", [chave, hash(sql)]);
      await cli.query("commit");
      console.log(`aplicada: ${chave}`);
    } catch (e) {
      await cli.query("rollback");
      throw new Error(`${chave}: ${e.message}`);
    }
  };

  for (const f of arquivos("migrations")) await rodar("migrations", f);
  if (process.argv.includes("--seed")) for (const f of arquivos("seeds")) await rodar("seeds", f);
  console.log("banco em dia.");
} finally {
  await cli.end();
}
