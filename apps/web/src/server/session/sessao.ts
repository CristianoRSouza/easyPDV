import "server-only";
import { z } from "zod";
import { readServerConfig } from "../config";
import { MENSAGEM_SEM_REDE, MENSAGEM_TIMEOUT, callApi, isFalhaDeRede } from "../backend/api-fetch";
import { SESSAO_EXPIRADA, bffErrorResponse, jsonResponse, parseJsonSafely } from "../backend/respostas";
import { SESSION_COOKIE, TERMINAL_COOKIE } from "./cookie-names";
import { expiredSessionCookie, readCookie, sessionCookie } from "./cookies";
import { nowSec, readClaims, type OperadorDaSessao } from "./jwt-claims";

/** Dados não secretos do operador logado — é o que o navegador pode ver. */
export interface OperadorPublico {
  codigoOperador: number;
  nomeOperador: string;
  codigoTerminal: number | null;
  codigoLoja: number | null;
}

/** Duração padrão se o token não trouxer `exp` (a API usa `JWT_TTL_HOURS`, 12 h no exemplo). */
const FALLBACK_MAX_AGE_SEC = 12 * 60 * 60;

const loginSchema = z.object({
  codigoOperador: z.coerce.number().int().positive(),
  senha: z.string().min(1),
  codigoTerminal: z.coerce.number().int().positive().optional(),
});

function publico(o: OperadorDaSessao): OperadorPublico {
  return { codigoOperador: o.codigoOperador, nomeOperador: o.nomeOperador, codigoTerminal: o.codigoTerminal, codigoLoja: o.codigoLoja };
}

function terminalDoCookie(cookieHeader: string | null): number | undefined {
  const value = Number(readCookie(cookieHeader, TERMINAL_COOKIE));
  return Number.isInteger(value) && value > 0 ? value : undefined;
}

/**
 * `POST /api/session/login` → `POST /auth/login` da API. O token vai para o cookie httpOnly;
 * o navegador recebe só `{ success, operador }`. Recusa de credencial segue o contrato da API
 * (decisões.md item 2: senha errada é 200 com `success:false`), sem o token.
 */
export async function login(rawBody: unknown, cookieHeader: string | null, fetchFn: typeof fetch = fetch): Promise<Response> {
  const config = readServerConfig();
  const parsed = loginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return bffErrorResponse(400, "corpo_invalido", "Informe o código do operador e a senha.");
  }
  const codigoTerminal = parsed.data.codigoTerminal ?? terminalDoCookie(cookieHeader);
  if (!codigoTerminal) {
    return bffErrorResponse(400, "terminal_nao_configurado", "Configure o terminal desta máquina antes de entrar.");
  }

  let response: Response;
  try {
    response = await callApi(
      config,
      {
        method: "POST",
        path: "/auth/login",
        headers: new Headers({ "content-type": "application/json", accept: "application/json" }),
        // Nome do campo conforme `authLoginRequisicao` do @easypdv/shared (snake_case).
        body: JSON.stringify({ codigoOperador: parsed.data.codigoOperador, senha: parsed.data.senha, codigo_terminal: codigoTerminal }),
      },
      fetchFn,
    );
  } catch (error) {
    if (isFalhaDeRede(error) && error.kind === "timeout") return bffErrorResponse(502, "api_timeout", MENSAGEM_TIMEOUT);
    return bffErrorResponse(502, "api_indisponivel", MENSAGEM_SEM_REDE);
  }

  const body = parseJsonSafely(await response.text());
  const data = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;

  if (response.ok && data.success === true && typeof data.token === "string") {
    const claims = readClaims(data.token, nowSec());
    if (!claims) return bffErrorResponse(502, "token_invalido", "O servidor do PDV devolveu um token inválido.");
    const maxAge = claims.expiraEm ? claims.expiraEm - nowSec() : FALLBACK_MAX_AGE_SEC;
    return jsonResponse(200, { success: true, operador: publico(claims) }, [sessionCookie(data.token, maxAge, config.secureCookies)]);
  }

  // Recusa: repassa status e corpo, sem nada que pareça token.
  const { token: _token, ...semToken } = data;
  void _token;
  const erro = typeof data.erro === "string" ? data.erro : typeof data.msgErro === "string" ? data.msgErro : "Não foi possível entrar.";
  return jsonResponse(response.ok ? 200 : response.status, { ...semToken, success: false, erro });
}

export function logout(): Response {
  const config = readServerConfig();
  const response = new Response(null, { status: 204 });
  response.headers.append("set-cookie", expiredSessionCookie(config.secureCookies));
  return response;
}

/** `GET /api/session`: quem está logado, lido do token (sem chamar a API). */
export function sessaoAtual(cookieHeader: string | null): Response {
  const config = readServerConfig();
  const token = readCookie(cookieHeader, SESSION_COOKIE);
  const claims = token ? readClaims(token, nowSec()) : null;
  if (!claims) {
    return bffErrorResponse(401, "sessao_expirada", SESSAO_EXPIRADA, token ? [expiredSessionCookie(config.secureCookies)] : []);
  }
  return jsonResponse(200, { success: true, operador: publico(claims) });
}
