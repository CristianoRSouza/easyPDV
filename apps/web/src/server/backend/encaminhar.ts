import "server-only";
import { readServerConfig } from "../config";
import { SESSION_COOKIE } from "../session/cookie-names";
import { expiredSessionCookie, readCookie } from "../session/cookies";
import { nowSec, readClaims } from "../session/jwt-claims";
import { MENSAGEM_SEM_REDE, MENSAGEM_TIMEOUT, callApi, isFalhaDeRede } from "./api-fetch";
import { SESSAO_EXPIRADA, bffErrorResponse } from "./respostas";

/** Cabeçalhos do navegador que atravessam o repasse. A autenticação é posta aqui. */
const FORWARDED_REQUEST_HEADERS = ["accept", "content-type"] as const;
/** Cabeçalhos da API que voltam ao navegador. Nada de cookie nem autenticação da API. */
const FORWARDED_RESPONSE_HEADERS = ["content-type", "content-disposition", "cache-control"] as const;

const INVALID_SEGMENTS = new Set(["", ".", ".."]);

/**
 * Rotas que o navegador não pode chamar pelo repasse. `POST /auth/login` devolve o token no
 * corpo: passar por aqui entregaria o JWT ao JavaScript da página. O login é `/api/session/login`.
 */
const BLOCKED = [{ method: "POST", path: "/auth/login" }];

export interface PedidoDeRepasse {
  method: string;
  segments: string[];
  search: string;
  headers: Headers;
  body: ArrayBuffer | null;
}

function pick(source: Headers, names: readonly string[]): Headers {
  const picked = new Headers();
  for (const name of names) {
    const value = source.get(name);
    if (value) picked.set(name, value);
  }
  return picked;
}

/** `/api/pdv/<...>` → `API_INTERNAL_URL/<...>`, com o Bearer do cookie httpOnly. */
export async function encaminhar(pedido: PedidoDeRepasse, fetchFn: typeof fetch = fetch): Promise<Response> {
  const config = readServerConfig();
  const expired = () => [expiredSessionCookie(config.secureCookies)];

  if (pedido.segments.length === 0 || pedido.segments.some((s) => INVALID_SEGMENTS.has(s))) {
    return bffErrorResponse(400, "caminho_invalido", "Caminho inválido.");
  }
  const path = `/${pedido.segments.map(encodeURIComponent).join("/")}`;
  if (BLOCKED.some((b) => b.method === pedido.method && b.path === path.toLowerCase())) {
    return bffErrorResponse(404, "rota_bloqueada", "Use /api/session/login para entrar.");
  }

  const headers = pick(pedido.headers, FORWARDED_REQUEST_HEADERS);
  const token = readCookie(pedido.headers.get("cookie"), SESSION_COOKIE);
  if (token) {
    if (!readClaims(token, nowSec())) {
      // Vencido ou ilegível: nem chega à API, e o cookie é apagado para o proxy parar de liberar as telas.
      return bffErrorResponse(401, "sessao_expirada", SESSAO_EXPIRADA, expired());
    }
    headers.set("authorization", `Bearer ${token}`);
  }
  // Sem cookie, a chamada segue sem Bearer: as rotas públicas (`/status`, `/auth/usuario/:codigo`)
  // funcionam e as demais recebem 401 da própria API.

  let backend: Response;
  try {
    backend = await callApi(
      config,
      { method: pedido.method, path, search: pedido.search, headers, body: pedido.body && pedido.body.byteLength > 0 ? pedido.body : null },
      fetchFn,
    );
  } catch (error) {
    if (isFalhaDeRede(error) && error.kind === "timeout") return bffErrorResponse(502, "api_timeout", MENSAGEM_TIMEOUT);
    return bffErrorResponse(502, "api_indisponivel", MENSAGEM_SEM_REDE);
  }

  const responseHeaders = pick(backend.headers, FORWARDED_RESPONSE_HEADERS);
  if (backend.status === 401) {
    for (const cookie of expired()) responseHeaders.append("set-cookie", cookie);
  }
  // Status e corpo da API passam intactos: o contrato legado decide pelo `success` do corpo.
  const semCorpo = backend.status === 204 || backend.status === 304 || pedido.method === "HEAD";
  return new Response(semCorpo ? null : backend.body, { status: backend.status, headers: responseHeaders });
}
