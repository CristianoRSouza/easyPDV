import type { CbsUfErro, CbsUfResposta, Cidade, CidadeErro, CidadeResposta, Uf } from "@easypdv/shared";
import { apiClient } from "@/shared/http/api-client";

export type { Cidade, Uf };

/** `GET /cbs/uf` — UFs para o Delivery e a NFC-e. Erro vira lista vazia (o select fica sem opções). */
export async function listarUfs(): Promise<Uf[]> {
  const r = await apiClient.get<CbsUfResposta | CbsUfErro>("/cbs/uf");
  return r?.success ? r.data : [];
}

/** `GET /cidade?uf=` */
export async function listarCidades(uf: string): Promise<Cidade[]> {
  const r = await apiClient.get<CidadeResposta | CidadeErro>(`/cidade?uf=${encodeURIComponent(uf.toUpperCase())}`);
  return r?.success ? r.data : [];
}
