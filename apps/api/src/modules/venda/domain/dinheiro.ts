/**
 * Conversões de dinheiro na borda. Todas as contas da venda são em CENTAVOS inteiros;
 * reais (number com 2 casas) só no banco (`numeric(14,2)`) e no JSON.
 */

/** Reais (number ou string do `pg`) → centavos inteiros, arredondando meio para cima. */
export function paraCentavos(reais: number | string | null | undefined): number {
  const n = typeof reais === "string" ? Number(reais) : (reais ?? 0);
  if (!Number.isFinite(n)) return 0;
  // toFixed evita 1.005*100 = 100.49999…
  return Math.round(Number((n * 100).toFixed(4)));
}

/** Centavos → reais com 2 casas (number). */
export function paraReais(centavos: number): number {
  return Math.round(centavos) / 100;
}

/** Quantidade com no máximo 3 casas (a coluna é numeric(14,3)). */
export function arredondarQuantidade(q: number): number {
  return Math.round(q * 1000) / 1000;
}

/** Percentual com no máximo 4 casas (a coluna é numeric(7,4)). */
export function arredondarPercentual(p: number): number {
  return Math.round(p * 10000) / 10000;
}

/** "R$ 1.234,56" para mensagens. */
export function formatarReais(centavos: number): string {
  const sinal = centavos < 0 ? "-" : "";
  const abs = Math.abs(Math.round(centavos));
  const inteiro = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sinal}R$ ${inteiro},${String(abs % 100).padStart(2, "0")}`;
}
