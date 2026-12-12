/** Regras de forma de pagamento que não dependem de banco. */

/** O front legado manda 601/602 para os cartões; a API usa -1/-2 (decisoes.md item 11). */
export function normalizarCodigoForma(codigo: number): number {
  if (codigo === 601) return -1;
  if (codigo === 602) return -2;
  return codigo;
}

/** Tipos de forma (`payment_methods.kind`) cujas parcelas nascem pagas (à vista). */
const A_VISTA = new Set(["cash", "pix", "card", "card_pos", "card_tef", "special_coupon", "voucher", "bank_deposit"]);

export function parcelaNascePaga(kind: string): boolean {
  return A_VISTA.has(kind);
}

export function eCartao(kind: string): boolean {
  return kind === "card" || kind === "card_pos" || kind === "card_tef";
}

export function eCheque(kind: string): boolean {
  return kind === "check" || kind === "third_party_check";
}

/** `CodigoDCP` 1..4 → texto que o front lê (o CancelarTEFDialog testa DÉBITO/PARCELADO/LOJA/ADM). */
export function descricaoDcp(dcp: number | null): string {
  switch (dcp) {
    case 1:
      return "DÉBITO";
    case 2:
      return "CRÉDITO À VISTA";
    case 3:
      return "CRÉDITO PARCELADO LOJA";
    case 4:
      return "CRÉDITO PARCELADO ADM";
    default:
      return "";
  }
}

/** tPag da NFC-e do cartão: débito 04, crédito 03. */
export function tPagDoCartao(dcp: number | null): string {
  return dcp === 1 ? "04" : "03";
}

/** Rótulo de pagamento do delivery (check da tabela `sale_deliveries`). */
export function rotuloDelivery(texto: string): "DINHEIRO" | "CARTÃO DE CRÉDITO" | "CARTÃO DE DÉBITO" | "PIX" {
  const t = texto
    .toUpperCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  if (t.includes("PIX")) return "PIX";
  if (t.includes("DEBITO")) return "CARTÃO DE DÉBITO";
  if (t.includes("CREDITO") || t.includes("CARTAO")) return "CARTÃO DE CRÉDITO";
  return "DINHEIRO";
}
