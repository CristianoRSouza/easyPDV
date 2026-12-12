import { TERMINAL_COOKIE } from "@/server/session/cookie-names";

/** Dez anos: é configuração da máquina, não da sessão. */
const MAX_AGE_SEC = 10 * 365 * 24 * 60 * 60;

export function parseTerminal(value: string | null | undefined): number | null {
  if (!value || !/^\d+$/.test(value.trim())) return null;
  const n = Number(value.trim());
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/**
 * Terminal desta máquina, num cookie comum (não é segredo). O BFF também o lê no login,
 * caso o formulário não o envie.
 */
export const terminalCookie = {
  read(): number | null {
    if (typeof document === "undefined") return null;
    for (const part of document.cookie.split(";")) {
      const [key, ...rest] = part.trim().split("=");
      if (key === TERMINAL_COOKIE) return parseTerminal(decodeURIComponent(rest.join("=")));
    }
    return null;
  },
  save(codigo: number): void {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${TERMINAL_COOKIE}=${codigo}; Path=/; Max-Age=${MAX_AGE_SEC}; SameSite=Strict${secure}`;
  },
  clear(): void {
    document.cookie = `${TERMINAL_COOKIE}=; Path=/; Max-Age=0; SameSite=Strict`;
  },
};
