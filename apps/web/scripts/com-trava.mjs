// Roda um comando com trava exclusiva (arquivo .trava-build), para dois `next build` não
// disputarem a mesma pasta .next. Uso: node scripts/com-trava.mjs npx next build
import { spawnSync } from "node:child_process";
import { closeSync, openSync, rmSync, statSync } from "node:fs";

const TRAVA = ".trava-build";
const ESPERA_MAX_MS = 20 * 60 * 1000;
const inicio = Date.now();
for (;;) {
  try {
    closeSync(openSync(TRAVA, "wx"));
    break;
  } catch {
    // Trava órfã (processo morreu): mais velha que 15 min é descartada.
    try {
      if (Date.now() - statSync(TRAVA).mtimeMs > 15 * 60 * 1000) rmSync(TRAVA, { force: true });
    } catch {}
    if (Date.now() - inicio > ESPERA_MAX_MS) {
      console.error("Trava ocupada por tempo demais.");
      process.exit(1);
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
}
let status = 1;
try {
  const [cmd, ...args] = process.argv.slice(2);
  status = spawnSync(cmd, args, { stdio: "inherit", shell: true }).status ?? 1;
} finally {
  rmSync(TRAVA, { force: true });
}
process.exit(status);
