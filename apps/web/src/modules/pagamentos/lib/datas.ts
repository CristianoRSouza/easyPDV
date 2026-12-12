/**
 * Datas do Checkout como "YYYY-MM-DD" (sem hora), calculadas em America/Sao_Paulo.
 *
 * Correção do legado (decisoes.md item 6): o legado fazia `new Date().toISOString().split("T")[0]`,
 * que é a data em UTC — depois das 21h em Brasília a venda saía com o vencimento do dia seguinte.
 */
export const FUSO_LOJA = "America/Sao_Paulo";

const RE_DATA = /^(\d{4})-(\d{2})-(\d{2})/;

/** Data de hoje em Brasília ("YYYY-MM-DD"). `agora` é injetável para teste. */
export function hojeBrasilia(agora: Date = new Date()): string {
  // en-CA formata como YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO_LOJA, year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
}

function partes(data: string): [number, number, number] | null {
  const m = RE_DATA.exec(data);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

const utc = (data: string) => {
  const p = partes(data);
  return p ? Date.UTC(p[0], p[1] - 1, p[2]) : NaN;
};

const deUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Só a parte da data de "2025-02-01T00:00:00" / ISO com fuso / "2025-02-01". "" se inválida. */
export function somenteData(valor: string | null | undefined): string {
  const p = valor ? partes(valor) : null;
  return p ? `${p[0]}-${String(p[1]).padStart(2, "0")}-${String(p[2]).padStart(2, "0")}` : "";
}

/** Soma dias a uma data "YYYY-MM-DD" (aritmética em UTC: sem horário de verão nem fuso). */
export function adicionarDias(data: string, dias: number): string {
  const base = utc(data);
  if (Number.isNaN(base)) return "";
  return deUtc(base + Math.round(dias) * 86_400_000);
}

/** Dias de `de` até `ate` (pode ser negativo). */
export function diasEntre(de: string, ate: string): number {
  return Math.round((utc(ate) - utc(de)) / 86_400_000);
}

/** Prazo ↔ vencimento a partir de uma data base (hoje em Brasília por padrão). */
export const vencimentoDoPrazo = (prazo: number, base: string = hojeBrasilia()) => adicionarDias(base, prazo);
export const prazoDoVencimento = (vencimento: string, base: string = hojeBrasilia()) => Math.max(0, diasEntre(base, vencimento));

/** "2025-02-01" → "01/02/2025". */
export function formatarDataBR(data: string | null | undefined): string {
  const p = data ? partes(data) : null;
  return p ? `${String(p[2]).padStart(2, "0")}/${String(p[1]).padStart(2, "0")}/${p[0]}` : "";
}

/** "01/02/2025" → "2025-02-01" ("" se inválida). */
export function dataBRParaISO(texto: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim());
  if (!m) return "";
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return deUtc(utc(iso)) === iso ? iso : "";
}

/** Formato aceito pelo `/venda/formapagto/add`: "YYYY-MM-DDT00:00:00" (data de Brasília). */
export const dataParaApi = (data: string) => (data ? `${data}T00:00:00` : "");

/**
 * Formato do `/venda/formapagto/edit` (ISO com fuso). O legado mandava `toISOString()` de um
 * horário local, que podia trocar o dia; aqui vai meia-noite de Brasília explícita.
 */
export const dataComFusoParaApi = (data: string) => (data ? `${data}T00:00:00-03:00` : "");
