import { apiClient } from "@/shared/http/api-client";

export interface StatusServidor {
  online: boolean;
  verificadoEm: number;
}

/**
 * `GET /status` (pública). Como no legado, o corpo não importa: online = a chamada voltou
 * da API (2xx ou corpo JSON); offline = falha de rede/BFF (502) ou corpo não JSON.
 */
export async function verificarStatus(): Promise<StatusServidor> {
  try {
    await apiClient.get<unknown>("/status");
    return { online: true, verificadoEm: Date.now() };
  } catch {
    return { online: false, verificadoEm: Date.now() };
  }
}
