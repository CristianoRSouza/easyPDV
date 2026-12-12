import type { FormaPagamento } from "../api/tipos";

/** Códigos de forma usados pelo Checkout (iguais ao `FORMA_PAGTO` do shared, com 601/602 do front). */
export const COD_FORMA = {
  DINHEIRO: 1,
  CHEQUE: 2,
  CHEQUE_TERCEIRO: 3,
  /** Exige conta bancária da empresa no parcelamento. */
  CONTA_BANCARIA: 4,
  CUPOM_ESPECIAL: 7,
  RECEBER_NA_ENTREGA: 17,
  DELIVERY: 103,
  PIX: 104,
  CARTAO_POS: 601,
  CARTAO_TEF: 602,
} as const;

export const CLIENTE_CONSUMIDOR = "9-9999";

/** A API devolve -1/-2; o front trabalha com 601 (POS) e 602 (TEF), como o legado. */
export function normalizarCodigoForma(codigo: number): number {
  if (codigo === -1) return COD_FORMA.CARTAO_POS;
  if (codigo === -2) return COD_FORMA.CARTAO_TEF;
  return codigo;
}

export type RotaForma = "valor" | "cupom-especial" | "delivery" | "cartao-pos" | "cartao-tef" | "parcelamento";

/** Roteamento por código, como no legado: 1 valor, 7 cupom, 103/17 delivery, 601 POS, 602 TEF, resto parcelamento. */
export function rotaDaForma(codigo: number): RotaForma {
  switch (codigo) {
    case COD_FORMA.DINHEIRO:
      return "valor";
    case COD_FORMA.CUPOM_ESPECIAL:
      return "cupom-especial";
    case COD_FORMA.DELIVERY:
    case COD_FORMA.RECEBER_NA_ENTREGA:
      return "delivery";
    case COD_FORMA.CARTAO_POS:
      return "cartao-pos";
    case COD_FORMA.CARTAO_TEF:
      return "cartao-tef";
    default:
      return "parcelamento";
  }
}

/** Forma que exige cliente cadastrado (`ativa_cliente_venda = "S"`) com a venda no consumidor final. */
export function exigeClienteCadastrado(forma: Pick<FormaPagamento, "ativa_cliente_venda">, codigoCliente: string | undefined | null): boolean {
  if (forma.ativa_cliente_venda !== "S") return false;
  const codigo = (codigoCliente ?? "").trim();
  return codigo === "" || codigo === CLIENTE_CONSUMIDOR;
}

/** "CARTAO DE CREDITO" → "Cartao De Credito" (mesmo `capitalizeWords` do legado). */
export function capitalizarPalavras(texto: string): string {
  return texto.toLowerCase().replace(/(^|\s)\S/g, (l) => l.toUpperCase());
}

export interface FormasClassificadas {
  dinheiro: FormaPagamento | null;
  favoritos: FormaPagamento[];
  normais: FormaPagamento[];
  escondidos: FormaPagamento[];
}

/**
 * Divide as formas como o painel do legado: Dinheiro fixo no topo; favoritos pela `ordem`;
 * as demais (não escondidas) e as escondidas em ordem alfabética pt-BR.
 */
export function classificarFormas(formas: FormaPagamento[]): FormasClassificadas {
  const dinheiro = formas.find((f) => f.codigoFormaPagto === COD_FORMA.DINHEIRO) ?? null;
  const resto = formas.filter((f) => f !== dinheiro);
  const alfabetica = (a: FormaPagamento, b: FormaPagamento) => a.descricao.localeCompare(b.descricao, "pt-BR");
  return {
    dinheiro,
    favoritos: resto.filter((f) => f.favorito === "S").sort((a, b) => (a.ordem ?? 999) - (b.ordem ?? 999)),
    normais: resto.filter((f) => f.favorito !== "S" && f.escondido !== "S").sort(alfabetica),
    escondidos: resto.filter((f) => f.escondido === "S" && f.favorito !== "S").sort(alfabetica),
  };
}

/** Atalhos do Checkout (F1 dinheiro, F2 POS, F3 TEF, F4 PIX). */
export const ATALHO_DA_FORMA: Record<number, string> = {
  [COD_FORMA.DINHEIRO]: "F1",
  [COD_FORMA.CARTAO_POS]: "F2",
  [COD_FORMA.CARTAO_TEF]: "F3",
  [COD_FORMA.PIX]: "F4",
};

/**
 * Como o legado, Cartão POS, Cartão TEF e PIX sempre aparecem no painel (são botões fixos lá);
 * quando a API não os devolve, entram com descrição padrão. Dinheiro também, se faltar.
 */
export function completarFormasEspeciais(formas: FormaPagamento[]): FormaPagamento[] {
  const tem = (cod: number) => formas.some((f) => f.codigoFormaPagto === cod);
  const pixPorTexto = formas.some((f) => f.descricao.trim().toUpperCase() === "PIX");
  const extras: FormaPagamento[] = [];
  if (!tem(COD_FORMA.DINHEIRO)) extras.push({ ...formaPadrao(COD_FORMA.DINHEIRO, "DINHEIRO"), permitir_troco: "S" });
  if (!tem(COD_FORMA.CARTAO_POS)) extras.push(formaPadrao(COD_FORMA.CARTAO_POS, "CARTÃO POS"));
  if (!tem(COD_FORMA.CARTAO_TEF)) extras.push(formaPadrao(COD_FORMA.CARTAO_TEF, "CARTÃO TEF"));
  if (!tem(COD_FORMA.PIX) && !pixPorTexto) extras.push(formaPadrao(COD_FORMA.PIX, "PIX"));
  return [...formas, ...extras];
}

/** Forma usada por um atalho: pelo código (PIX também pela descrição, como o legado). */
export function formaDoAtalho(formas: FormaPagamento[], codigo: number): FormaPagamento | undefined {
  return formas.find((f) => f.codigoFormaPagto === codigo) ?? (codigo === COD_FORMA.PIX ? formas.find((f) => f.descricao.trim().toUpperCase() === "PIX") : undefined);
}

/** Forma "sintética" para quando a API não devolveu o código (ex.: POS/TEF sem cadastro). */
export function formaPadrao(codigo: number, descricao: string): FormaPagamento {
  return { codigoFormaPagto: codigo, descricao, permitir_troco: "N", ativa_cliente_venda: "N", favorito: "N", escondido: "N", ordem: 999 };
}
