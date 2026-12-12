import "server-only";

/**
 * Cabeçalho que marca as respostas geradas pelo próprio BFF (e não pela API). O cliente do
 * navegador trata essas como falha de infraestrutura; as da API seguem o contrato legado,
 * em que o corpo JSON decide pelo campo `success`.
 */
export const BFF_ORIGIN_HEADER = "x-pdv-origem";

/** Corpo de erro do BFF: mesmos campos que o front legado lê (`success`, `msgErro`, `erro`) + `code`. */
export interface BffErrorBody {
  success: false;
  statusCode: number;
  code: string;
  msgErro: string;
  erro: string;
}

export function bffError(status: number, code: string, message: string): BffErrorBody {
  return { success: false, statusCode: status, code, msgErro: message, erro: message };
}

export const SESSAO_EXPIRADA = "Sua sessão expirou. Entre de novo.";

export function jsonResponse(status: number, body: unknown, setCookies: string[] = [], fromBff = false): Response {
  const headers = new Headers({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  if (fromBff) headers.set(BFF_ORIGIN_HEADER, "bff");
  for (const cookie of setCookies) headers.append("set-cookie", cookie);
  return new Response(JSON.stringify(body), { status, headers });
}

/** Resposta de erro do próprio BFF (rede, timeout, caminho inválido, sessão ausente). */
export function bffErrorResponse(status: number, code: string, message: string, setCookies: string[] = []): Response {
  return jsonResponse(status, bffError(status, code, message), setCookies, true);
}

export function parseJsonSafely(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
