import { apiClient } from "@/shared/http/api-client";
import type { LojaInfo, LojaResposta } from "./tipos";

/** Lança quando a API diz `success:false` (mesma regra do `useLojaInfo` legado). */
export async function obterLoja(): Promise<LojaInfo> {
  const resposta = await apiClient.get<LojaResposta>("/loja/pdv");
  if (!resposta?.success) throw new Error(resposta?.erro ?? "Erro ao buscar dados da loja.");
  return resposta.loja;
}
