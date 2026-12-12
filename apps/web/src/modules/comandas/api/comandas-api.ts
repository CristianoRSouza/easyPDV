import type { ComandasPdvResposta } from "@easypdv/shared";
import { apiClient } from "@/shared/http/api-client";

/** `GET /comandas/pdv` (família D). No erro a API devolve `[]` com HTTP 500; algo que não é lista vira exceção. */
export async function listarComandas(): Promise<ComandasPdvResposta> {
  const r = await apiClient.get<unknown>("/comandas/pdv");
  if (Array.isArray(r)) return r as ComandasPdvResposta;
  throw new Error("Não foi possível carregar as comandas.");
}
