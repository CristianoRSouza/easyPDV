import { ApiError } from "./api-error";
import { notifySessionExpired } from "./session-events";

/** Mesmo valor de `BFF_ORIGIN_HEADER` (server/backend/respostas.ts), que não pode ser importado aqui. */
const BFF_ORIGIN_HEADER = "x-pdv-origem";

export const PDV_BASE = "/api/pdv";
export const SESSION_BASE = "/api/session";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface RequestOptions {
  method?: Method;
  body?: unknown;
  signal?: AbortSignal;
}

/** Lê o corpo como JSON sem quebrar quando ele não é JSON. */
export async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** O navegador só conhece o BFF do Next; o token vai no cookie httpOnly, posto pelo servidor. */
export async function request(path: string, options: RequestOptions = {}, base = PDV_BASE): Promise<Response> {
  const headers = new Headers({ accept: "application/json" });
  if (options.body !== undefined) headers.set("content-type", "application/json");
  try {
    return await fetch(`${base}${path}`, {
      method: options.method ?? "GET",
      headers,
      credentials: "same-origin",
      cache: "no-store",
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(0, "rede", "Não foi possível contactar o servidor do PDV.");
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object";

function messageOf(body: unknown, status: number): string {
  if (isObject(body)) {
    for (const key of ["erro", "msgErro", "msgerro", "message"]) {
      const value = body[key];
      if (typeof value === "string" && value.trim()) return value;
    }
  }
  return `Falha na requisição (HTTP ${status}).`;
}

/**
 * Regras do legado (rotas.md §0.3), sem o reload de página:
 * - 2xx → corpo JSON;
 * - 401 → avisa a sessão expirada (o listener leva ao login) e lança;
 * - erro gerado pelo próprio BFF (rede, timeout, caminho) → lança `ApiError`;
 * - outro não-2xx com corpo JSON → DEVOLVE o corpo, como o legado: a tela decide pelo `success`;
 * - não-2xx sem corpo JSON → lança.
 */
export async function toResult<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  const body = await readBody(response);
  if (response.ok) return body as T;
  if (response.status === 401) {
    notifySessionExpired();
    throw new ApiError(401, "sessao_expirada", messageOf(body, 401));
  }
  if (response.headers.get(BFF_ORIGIN_HEADER) === "bff") {
    const code = isObject(body) && typeof body.code === "string" ? body.code : `http_${response.status}`;
    throw new ApiError(response.status, code, messageOf(body, response.status));
  }
  if (isObject(body)) return body as T;
  throw new ApiError(response.status, `http_${response.status}`, messageOf(body, response.status));
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return toResult<T>(await request(path, options));
}

export const apiClient = {
  get: <T>(path: string, signal?: AbortSignal) => apiRequest<T>(path, { signal }),
  post: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: "POST", body: body ?? {} }),
  put: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: "PUT", body: body ?? {} }),
};
