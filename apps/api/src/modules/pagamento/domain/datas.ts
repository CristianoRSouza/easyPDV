/**
 * Datas de calendário ("YYYY-MM-DD") em America/Sao_Paulo, sem hora. Contas feitas em UTC puro
 * sobre a data (sem fuso), para não sofrer com horário de verão.
 */

const RE_DATA = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * Data local a partir do que o front manda (decisoes.md item 6):
 * - "YYYY-MM-DD" ou "YYYY-MM-DDTHH:mm:ss" (sem fuso) → a própria data;
 * - ISO com fuso ("…T15:00:00.000Z", do `/formapagto/edit`) → a data em São Paulo.
 * "" → null.
 */
export function dataLocal(texto: string | null | undefined): string | null {
  const s = (texto ?? "").trim();
  if (!s) return null;
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(s)) {
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return null;
    return hojeEm(d);
  }
  const m = RE_DATA.exec(s);
  if (!m) return null;
  const data = `${m[1]}-${m[2]}-${m[3]}`;
  return deUtc(paraUtc(data)) === data ? data : null; // recusa 2025-13-99, 2025-02-30…
}

/** Data de hoje (ou do instante dado) em America/Sao_Paulo. */
export function hojeEm(instante: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(instante);
}

function paraUtc(data: string): Date {
  const [a, m, d] = data.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d));
}

function deUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function somarDias(data: string, dias: number): string {
  const d = paraUtc(data);
  d.setUTCDate(d.getUTCDate() + dias);
  return deUtc(d);
}

/** Soma meses mantendo o dia; se o mês não tem o dia (31/02), usa o último dia do mês. */
export function somarMeses(data: string, meses: number, dia = Number(data.slice(8, 10))): string {
  const [a, m] = data.split("-").map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 + meses, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(dia, ultimo));
  return deUtc(alvo);
}

/** Dias corridos de `de` até `ate` (negativo se `ate` vem antes). */
export function diasEntre(de: string, ate: string): number {
  return Math.round((paraUtc(ate).getTime() - paraUtc(de).getTime()) / 86_400_000);
}

/** "YYYY-MM-DD" → "YYYY-MM-DDT00:00:00", o formato de data das respostas do legado. */
export function comHora(data: string): string {
  return `${data}T00:00:00`;
}
