import "server-only";

/** O que o token da API carrega (ver `apps/api/src/common/auth/token.service.ts`). */
export interface OperadorDaSessao {
  codigoOperador: number;
  nomeOperador: string;
  codigoTerminal: number | null;
  codigoLoja: number | null;
  /** Expiração em segundos desde a época. */
  expiraEm: number | null;
}

/**
 * Lê as claims SEM validar a assinatura — serve para exibir quem está logado e para não
 * repassar um token já vencido. Quem valida o token de verdade é a API, em toda chamada.
 */
export function readClaims(token: string, nowSec: number): OperadorDaSessao | null {
  const payload = token.split(".")[1];
  if (!payload) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Record<string, unknown>;
    const id = Number(claims.sub);
    if (typeof claims.sub !== "string" || !Number.isInteger(id)) return null;
    const exp = typeof claims.exp === "number" ? claims.exp : null;
    if (exp !== null && exp <= nowSec) return null;
    return {
      codigoOperador: id,
      nomeOperador: typeof claims.nm === "string" ? claims.nm : "",
      codigoTerminal: typeof claims.tm === "number" ? claims.tm : null,
      codigoLoja: typeof claims.st === "number" ? claims.st : null,
      expiraEm: exp,
    };
  } catch {
    return null;
  }
}

export const nowSec = () => Math.floor(Date.now() / 1000);
