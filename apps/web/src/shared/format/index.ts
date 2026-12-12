/** 12345678000190 → 12.345.678/0001-90. Outros tamanhos voltam como vieram. */
export function formatCNPJ(cnpj: string | null | undefined): string {
  const d = (cnpj ?? "").replace(/\D/g, "");
  if (d.length !== 14) return cnpj ?? "";
  return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
}

const BRL = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Centavos inteiros → "1.234,56" (sem o "R$"). */
export const formatCentavos = (centavos: number) => BRL.format(centavos / 100);

/** Reais → "1.234,56". */
export const formatReais = (valor: number) => BRL.format(valor);

export const pad6 = (n: number) => String(n).padStart(6, "0");
