import type { ChargeAgenteTef } from "@easypdv/shared";

/** Só os dígitos do NSU (o operador pode digitar espaços, pontos etc.). */
export function somenteDigitosNsu(nsu: string | number | null | undefined): string {
  return String(nsu ?? "").replace(/\D/g, "");
}

/**
 * NSU com 9 dígitos (zeros à esquerda). O legado só aplicava isso na busca por NSU e no
 * cancelamento administrativo; as demais rotas do agente recebem o NSU como ele veio
 * (`tef-local.md` §0). Mantemos a mesma regra por rota, mas sempre limpando não-dígitos.
 */
export function nsuNoveDigitos(nsu: string | number | null | undefined): string {
  const d = somenteDigitosNsu(nsu);
  return d ? d.padStart(9, "0") : "";
}

/** NSU de uma transação do agente: `nsu` ou, sem ele, os 9 últimos dígitos de `merchantChargeId`. */
export function nsuDaTransacao(charge: Pick<ChargeAgenteTef, "nsu" | "merchantChargeId"> | null | undefined): string {
  if (!charge) return "";
  const nsu = somenteDigitosNsu(charge.nsu);
  if (nsu) return nsu;
  return somenteDigitosNsu(charge.merchantChargeId?.slice(-9));
}

/** Mesmo NSU, ignorando zeros à esquerda ("000123" ≡ "123"). */
export function mesmoNsu(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = somenteDigitosNsu(a).replace(/^0+/, "");
  const nb = somenteDigitosNsu(b).replace(/^0+/, "");
  return na !== "" && na === nb;
}
