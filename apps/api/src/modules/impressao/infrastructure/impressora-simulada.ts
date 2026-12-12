import { Logger } from "@nestjs/common";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { Impressora } from "../domain/impressora";

/**
 * `apps/api/var/impressoes`. Vale para `src/` (Vitest) e `dist/` (build), que ficam no mesmo nível
 * dentro de `apps/api`: modules/impressao/infrastructure → 4 níveis acima.
 */
export const PASTA_IMPRESSOES_PADRAO = resolve(__dirname, "..", "..", "..", "..", "var", "impressoes");

/** "Cupom NFC-e nº 12!" → "cupom-nfc-e-n-12". */
export function nomeSeguro(titulo: string): string {
  const s = titulo
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return s || "impressao";
}

/** "2026-12-10T14-30-05-123" no horário local do servidor (o PDV roda no fuso da loja). */
function carimbo(d: Date): string {
  const p = (n: number, t = 2) => String(n).padStart(t, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}-${p(d.getMilliseconds(), 3)}`;
}

/**
 * Adaptador SIMULADO da porta `Impressora`: grava o cupom em texto em
 * `var/impressoes/<data>-<terminal>-<titulo>.txt` e escreve no log. O real (ESC/POS por TCP 9100)
 * implementa a mesma interface.
 */
export class ImpressoraSimulada implements Impressora {
  private readonly log = new Logger("ImpressoraSimulada");

  constructor(
    private readonly pasta = PASTA_IMPRESSOES_PADRAO,
    private readonly agora: () => Date = () => new Date(),
  ) {}

  /** Grava e devolve o caminho do arquivo (a porta devolve `void`; o caminho serve aos testes). */
  async gravar(p: { titulo: string; linhas: string[]; terminalCode: number }): Promise<string> {
    await mkdir(this.pasta, { recursive: true });
    const base = `${carimbo(this.agora())}-${p.terminalCode}-${nomeSeguro(p.titulo)}`;
    const conteudo = p.linhas.join("\n") + "\n";
    for (let n = 0; n < 1000; n++) {
      const arquivo = join(this.pasta, `${base}${n ? `-${n}` : ""}.txt`);
      try {
        await writeFile(arquivo, conteudo, { encoding: "utf8", flag: "wx" });
        this.log.log(`Impressão simulada (terminal ${p.terminalCode}): "${p.titulo}", ${p.linhas.length} linhas → ${arquivo}`);
        return arquivo;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      }
    }
    throw new Error("Não foi possível criar o arquivo da impressão simulada.");
  }

  async imprimir(p: { titulo: string; linhas: string[]; terminalCode: number }): Promise<void> {
    await this.gravar(p);
  }
}
