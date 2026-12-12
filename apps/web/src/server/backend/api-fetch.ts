import "server-only";
import type { ServerConfig } from "../config";
import { timeoutFor } from "../config";

export type FalhaDeRede = { kind: "timeout" | "network" };

export function isFalhaDeRede(value: unknown): value is FalhaDeRede {
  return !!value && typeof value === "object" && "kind" in value && ((value as FalhaDeRede).kind === "timeout" || (value as FalhaDeRede).kind === "network");
}

export interface ApiCall {
  method: string;
  /** Sempre começa com `/` e é relativo ao prefixo `/api` da API Nest. */
  path: string;
  search?: string;
  headers: Headers;
  body?: BodyInit | null;
}

/**
 * Chama a API Nest com timeout. Lança `FalhaDeRede` (e não o erro cru do fetch) para o
 * chamador decidir a resposta 502 sem precisar conhecer detalhes do runtime.
 */
export async function callApi(config: ServerConfig, call: ApiCall, fetchFn: typeof fetch = fetch): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutFor(config, call.path));
  try {
    const response = await fetchFn(`${config.apiUrl}${call.path}${call.search ?? ""}`, {
      method: call.method,
      headers: call.headers,
      body: call.body ?? null,
      cache: "no-store",
      redirect: "manual",
      signal: controller.signal,
    });
    // O corpo pode continuar chegando depois disto; o timeout cobre só até os cabeçalhos.
    return response;
  } catch {
    throw { kind: timedOut ? "timeout" : "network" } satisfies FalhaDeRede;
  } finally {
    clearTimeout(timer);
  }
}

export const MENSAGEM_TIMEOUT = "O servidor do PDV demorou demais para responder. Tente novamente.";
export const MENSAGEM_SEM_REDE = "Não foi possível contactar o servidor do PDV. Verifique se a API está em execução.";
