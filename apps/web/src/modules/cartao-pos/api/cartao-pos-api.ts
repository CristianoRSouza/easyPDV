import type { AdquirenteCartao, OperadoraCartao, PlanoCartao } from "@easypdv/shared";
import { apiClient } from "@/shared/http/api-client";

export type { AdquirenteCartao, OperadoraCartao, PlanoCartao };

/** Família D (array cru): qualquer outra coisa vira lista vazia. */
const lista = <T>(r: unknown): T[] => (Array.isArray(r) ? (r as T[]) : []);

/** `GET /adquirentecartao` */
export async function listarAdquirentes(): Promise<AdquirenteCartao[]> {
  return lista<AdquirenteCartao>(await apiClient.get<unknown>("/adquirentecartao"));
}

/** `GET /operadoracartao?str_id=` — bandeiras do adquirente. */
export async function listarBandeiras(strId: string): Promise<OperadoraCartao[]> {
  return lista<OperadoraCartao>(await apiClient.get<unknown>(`/operadoracartao?str_id=${encodeURIComponent(strId)}`));
}

/** `GET /planocartao?n_codigoopcartao=&str_id=` — opções/parcelas da bandeira no adquirente. */
export async function listarPlano(codigoOpCartao: string, strId: string): Promise<PlanoCartao[]> {
  const q = new URLSearchParams({ n_codigoopcartao: codigoOpCartao, str_id: strId });
  return lista<PlanoCartao>(await apiClient.get<unknown>(`/planocartao?${q.toString()}`));
}
