import type { BalancaPesoErro, BalancaPesoResposta, ProdutosPdvErro, ProdutosPdvResposta } from "@easypdv/shared";
import { apiClient } from "@/shared/http/api-client";

/** `GET /produtos/pdv` (família D). Erro vem como `{ success:false, error }` e vira exceção para a tela mostrar. */
export async function listarProdutos(): Promise<ProdutosPdvResposta> {
  const r = await apiClient.get<ProdutosPdvResposta | ProdutosPdvErro>("/produtos/pdv");
  if (Array.isArray(r)) return r;
  throw new Error(r?.error || "Não foi possível carregar os produtos.");
}

export const lerPesoBalanca = () => apiClient.get<BalancaPesoResposta | BalancaPesoErro>("/balanca/peso");
