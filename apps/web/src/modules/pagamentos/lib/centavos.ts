/**
 * Contas de dinheiro do Checkout em CENTAVOS inteiros (o legado somava floats e comparava com
 * tolerância de 0,01). Reais só na borda: API e exibição.
 */

/** Teto de digitação: R$ 999.999,99. */
export const MAX_CENTAVOS = 99_999_999;

export const paraCentavos = (reais: number | null | undefined) => Math.round((Number(reais) || 0) * 100);
export const paraReais = (centavos: number) => Math.round(centavos) / 100;

export interface ResumoPagamentos {
  totalCentavos: number;
  pagoCentavos: number;
  /** Quanto falta receber (0 quando pago ≥ total). */
  restanteCentavos: number;
  /** Excedente (troco) quando pago > total. */
  trocoCentavos: number;
  /** Pago cobre o total: libera "Confirmar venda". */
  quitado: boolean;
  /** 0..100. */
  progresso: number;
}

export function resumirPagamentos(totalCentavos: number, valoresPagosCentavos: number[]): ResumoPagamentos {
  const pagoCentavos = valoresPagosCentavos.reduce((s, v) => s + v, 0);
  const diferenca = totalCentavos - pagoCentavos;
  const progresso = totalCentavos > 0 ? Math.min(100, Math.round((pagoCentavos / totalCentavos) * 100)) : pagoCentavos > 0 ? 100 : 0;
  return {
    totalCentavos,
    pagoCentavos,
    restanteCentavos: Math.max(0, diferenca),
    trocoCentavos: Math.max(0, -diferenca),
    quitado: totalCentavos > 0 && pagoCentavos >= totalCentavos,
    progresso,
  };
}

/** Prévia do diálogo de valor: o que fica pendente e o troco do valor digitado. */
export function previaValor(valorCentavos: number, restanteCentavos: number) {
  return {
    pendenteCentavos: Math.max(0, restanteCentavos - valorCentavos),
    trocoCentavos: Math.max(0, valorCentavos - restanteCentavos),
  };
}

/** Valor acima do restante numa forma sem troco (`permitir_troco = "N"`). */
export function trocoNaoPermitido(valorCentavos: number, restanteCentavos: number, permitirTroco: string | undefined): boolean {
  return permitirTroco === "N" && valorCentavos > restanteCentavos;
}

/**
 * Digitação estilo caixa (centavos à direita). Na primeira tecla depois de abrir (`substituir`),
 * o valor pré-preenchido é trocado pelo dígito, como no legado.
 */
export function digitarCentavos(atual: number, tecla: string, substituir = false): number {
  if (!/^\d{1,2}$/.test(tecla)) return atual;
  const base = substituir ? 0 : atual;
  const novo = tecla === "00" ? base * 100 : base * 10 + Number(tecla);
  return novo <= MAX_CENTAVOS ? novo : atual;
}

export const apagarCentavos = (atual: number) => Math.floor(atual / 10);

/** "12,34" / "1.234,56" / "12.5" → centavos (entrada de texto livre). */
export function textoParaCentavos(texto: string): number {
  const limpo = texto.trim().replace(/\s/g, "");
  if (!limpo) return 0;
  const normalizado = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  const n = Number(normalizado);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}
