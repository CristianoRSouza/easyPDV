/** Mesmo teto do legado: R$ 999.999,99 digitados em centavos. */
export const MAX_CENTAVOS = 99_999_999;

/** Reais → centavos inteiros, sem erro de ponto flutuante (12.3 → 1230). */
export const reaisParaCentavos = (reais: number) => Math.round(reais * 100);

/** Acrescenta dígitos ao valor em centavos (estilo caixa registradora), respeitando o teto. */
export function digitarCentavos(atual: number, tecla: string, primeiraDigitacao: boolean): number {
  const base = primeiraDigitacao ? "" : String(atual);
  const novo = Number(`${base}${tecla}`);
  if (!Number.isFinite(novo)) return atual;
  return novo <= MAX_CENTAVOS ? novo : atual;
}

export const apagarCentavos = (atual: number) => Math.floor(atual / 10);
