import "server-only";
import { SESSION_COOKIE } from "./cookie-names";

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) {
      try {
        return decodeURIComponent(rest.join("="));
      } catch {
        // Cookie vem do cliente: valor mal formado (ex.: "%") é sessão ausente, não 500.
        return null;
      }
    }
  }
  return null;
}

function serialize(value: string, maxAgeSec: number, secure: boolean): string {
  const attributes = [`${SESSION_COOKIE}=${value}`, "Path=/", "HttpOnly", "SameSite=Strict", `Max-Age=${maxAgeSec}`];
  if (secure) attributes.push("Secure");
  return attributes.join("; ");
}

export const sessionCookie = (token: string, maxAgeSec: number, secure: boolean) =>
  serialize(encodeURIComponent(token), Math.max(0, Math.floor(maxAgeSec)), secure);

export const expiredSessionCookie = (secure: boolean) => serialize("", 0, secure);
