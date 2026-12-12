/**
 * Regras do `DiscountDialog` legado. O valor é digitado como uma sequência de dígitos:
 * em % com uma casa decimal (`105` = 10,5%), em R$ com duas (`1050` = R$ 10,50).
 */
export type TipoValor = "percentual" | "valor";

export interface EntradaDesconto {
  digitos: string;
  tipo: TipoValor;
  /** `true` desconto, `false` acréscimo. */
  desconto: boolean;
}

const MAX_DIGITOS: Record<TipoValor, number> = { percentual: 4, valor: 8 };

export function digitar(entrada: EntradaDesconto, tecla: string): string {
  if (entrada.digitos === "0") return tecla === "00" ? "0" : tecla;
  const novo = entrada.digitos + tecla;
  return novo.length > MAX_DIGITOS[entrada.tipo] ? entrada.digitos : novo;
}

export const apagar = (digitos: string) => (digitos.length > 1 ? digitos.slice(0, -1) : "0");

/** Valor numérico digitado: % (uma casa) ou R$ (duas casas). */
export function valorDigitado(entrada: Pick<EntradaDesconto, "digitos" | "tipo">): number {
  const n = Number(entrada.digitos) || 0;
  return entrada.tipo === "percentual" ? n / 10 : n / 100;
}

/** Ajuste em R$ com sinal (negativo = desconto) para a prévia do novo total. */
export function ajustePrevisto(entrada: EntradaDesconto, subtotal: number): number {
  const v = valorDigitado(entrada);
  const ajuste = entrada.tipo === "percentual" ? (subtotal * v) / 100 : v;
  const arred = Math.round(ajuste * 100) / 100;
  return entrada.desconto ? -arred : arred;
}

/** Mensagem do erro de validação ou `null`. Valor zero não é erro, só desabilita o "Aplicar". */
export function erroDesconto(entrada: EntradaDesconto, subtotal: number): string | null {
  if (!entrada.desconto) return null;
  const v = valorDigitado(entrada);
  if (entrada.tipo === "percentual" && v > 100) return "Desconto não pode ser maior que 100%";
  if (entrada.tipo === "valor" && v > subtotal) return "Desconto não pode ser maior que o total";
  return null;
}

export const podeAplicar = (entrada: EntradaDesconto, subtotal: number) =>
  valorDigitado(entrada) > 0 && erroDesconto(entrada, subtotal) === null;

/** Texto do visor: "10,5%" ou "R$ 10,50". */
export function textoVisor(entrada: Pick<EntradaDesconto, "digitos" | "tipo">): string {
  const v = valorDigitado(entrada);
  return entrada.tipo === "percentual" ? `${v.toFixed(1).replace(".", ",")}%` : `R$ ${v.toFixed(2).replace(".", ",")}`;
}

/** Corpo de `PUT /venda/desconto` (sem os códigos da venda). */
export function corpoDesconto(valor: number, tipo: TipoValor, desconto: boolean) {
  return {
    tipo_operacao: desconto ? ("DESCONTO" as const) : ("ACRESCIMO" as const),
    tipo_desconto: tipo === "percentual" ? ("%" as const) : ("R$" as const),
    n_desc_acre_porc_geral: tipo === "percentual" ? valor : 0,
    n_desc_acre_dinh_geral: tipo === "valor" ? valor : 0,
  };
}

/** Remover = DESCONTO, R$, 0 (contratos: `vendaDescontoRequisicao`). */
export const CORPO_REMOVER_DESCONTO = corpoDesconto(0, "valor", true);

/** Entrada inicial a partir do ajuste já aplicado na venda (ou do último tipo usado). */
export function entradaInicial(
  atual: { tipo: TipoValor; valor: number; desconto: boolean } | null,
  ultimo: { tipo: TipoValor; desconto: boolean },
): EntradaDesconto {
  if (atual && atual.valor !== 0) {
    const fator = atual.tipo === "percentual" ? 10 : 100;
    return { digitos: String(Math.round(Math.abs(atual.valor) * fator)), tipo: atual.tipo, desconto: atual.desconto };
  }
  return { digitos: "0", ...ultimo };
}

/** Ajuste aplicado na venda a partir dos `descontos` do backend. */
export function ajusteAtual(
  descontos: { desc_acre_porc_prod: number; desc_acre_dinh_prod: number; desc_acre_dinh_serv: number; str_tipo_desconto?: string } | null,
): { tipo: TipoValor; valor: number; desconto: boolean } | null {
  if (!descontos) return null;
  const emReais = descontos.desc_acre_dinh_prod + descontos.desc_acre_dinh_serv;
  if (emReais === 0 && descontos.desc_acre_porc_prod === 0) return null;
  const tipo: TipoValor = descontos.str_tipo_desconto
    ? descontos.str_tipo_desconto === "%"
      ? "percentual"
      : "valor"
    : descontos.desc_acre_porc_prod !== 0
      ? "percentual"
      : "valor";
  const valor = tipo === "percentual" ? Math.abs(descontos.desc_acre_porc_prod) : Math.abs(emReais);
  const sinal = emReais !== 0 ? emReais : descontos.desc_acre_porc_prod;
  return { tipo, valor, desconto: sinal < 0 };
}
