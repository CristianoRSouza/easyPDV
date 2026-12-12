import type { ItemPendenteNcm, NfceCorrigirNcmRequisicaoEntrada } from "@easypdv/shared";

/** "12345678" → "1234.56.78" (máscara progressiva, até 8 dígitos). */
export function mascararNcm(valor: string): string {
  const d = valor.replace(/\D/g, "").slice(0, 8);
  if (d.length > 6) return `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6)}`;
  if (d.length > 4) return `${d.slice(0, 4)}.${d.slice(4)}`;
  return d;
}

export const ncmCompleto = (valor: string) => valor.replace(/\D/g, "").length === 8;

export interface StatusNcm {
  validando: boolean;
  /** null = ainda não validado. */
  valido: boolean | null;
  mensagem: string;
}

export type ItemCorrigirNcm = NfceCorrigirNcmRequisicaoEntrada["itens"][number];

export type ResultadoMontagem = { ok: true; itens: ItemCorrigirNcm[] } | { ok: false; erro: string };

/**
 * Itens do `/nfce/corrigir-ncm`: só os NCMs digitados com 8 dígitos; cada um precisa ter sido
 * validado como ativo. Nenhum NCM → erro (mesma regra do legado).
 */
export function montarItensCorrecao(
  itens: ItemPendenteNcm[],
  editados: Record<number, string>,
  status: Record<number, StatusNcm>,
): ResultadoMontagem {
  const saida: ItemCorrigirNcm[] = [];
  for (const item of itens) {
    const digitado = editados[item.n_itemproduto];
    if (!digitado || !ncmCompleto(digitado)) continue;
    const st = status[item.n_itemproduto];
    if (!st || st.valido !== true) {
      return { ok: false, erro: `O NCM ${mascararNcm(digitado)} não é válido ou não está ativo. ${st?.mensagem ?? ""}`.trim() };
    }
    saida.push({
      n_codigoproduto: item.n_codigoproduto,
      ncm: digitado.replace(/\D/g, ""),
      n_controlecaixa: item.n_controlecaixa,
      n_codigocupom: item.n_codigocupom,
      n_itemproduto: item.n_itemproduto,
      n_controleorcamento: item.n_controleorcamento,
      n_codigoorcamento: item.n_codigoorcamento,
      n_itemorcamento: 0,
    });
  }
  if (!saida.length) return { ok: false, erro: "Preencha pelo menos um NCM válido antes de salvar." };
  return { ok: true, itens: saida };
}
