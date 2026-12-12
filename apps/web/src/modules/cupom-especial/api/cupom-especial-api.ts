import type { NfceFormaPagamento, NfceFormasPagamentoErro, NfceFormasPagamentoResposta } from "@easypdv/shared";
import { apiClient } from "@/shared/http/api-client";

export type { NfceFormaPagamento };

/** `GET /nfce/formapagto`: formas fiscais (tPag) do cupom especial. Erro → lista vazia, como no legado. */
export async function listarFormasFiscais(): Promise<NfceFormaPagamento[]> {
  const r = await apiClient.get<NfceFormasPagamentoResposta | NfceFormasPagamentoErro>("/nfce/formapagto");
  return r?.success && Array.isArray(r.data) ? r.data : [];
}
