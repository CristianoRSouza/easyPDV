import "server-only";

export interface ServerConfig {
  /** Base da API Nest vista pelo servidor do Next, sem barra final (ex.: http://localhost:8888/api). */
  apiUrl: string;
  /** Cookie de sessão com `Secure`. */
  secureCookies: boolean;
  /** Tempo máximo de uma chamada comum à API. */
  timeoutMs: number;
  /** Tempo máximo das rotas fiscais lentas (emissão/cancelamento de NFC-e). */
  longTimeoutMs: number;
}

export const DEFAULT_API_URL = "http://localhost:8888/api";
const DEFAULT_TIMEOUT_MS = 20_000;
/** O legado esperava 60 s pela emissão da NFC-e; o BFF dá folga para a API responder primeiro. */
const DEFAULT_LONG_TIMEOUT_MS = 90_000;

const withoutTrailingSlash = (url: string) => url.replace(/\/+$/, "");

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Lida a cada requisição (é barato): os testes trocam o ambiente com `vi.stubEnv`.
 * `SESSION_COOKIE_SECURE` existe porque o PDV costuma rodar em HTTP puro na rede da loja, e o
 * navegador descarta cookie `Secure` fora de HTTPS — mesmo ajuste do Manager V2.
 */
export function readServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const rawUrl = env.API_INTERNAL_URL?.trim() || DEFAULT_API_URL;
  try {
    new URL(rawUrl);
  } catch {
    throw new Error(`Configuração inválida do servidor — API_INTERNAL_URL não é uma URL: "${rawUrl}".`);
  }
  const secureFlag = env.SESSION_COOKIE_SECURE?.trim();
  return {
    apiUrl: withoutTrailingSlash(rawUrl),
    secureCookies: secureFlag === "true" || secureFlag === "false" ? secureFlag === "true" : env.NODE_ENV === "production",
    timeoutMs: positiveInt(env.API_TIMEOUT_MS, DEFAULT_TIMEOUT_MS),
    longTimeoutMs: positiveInt(env.API_LONG_TIMEOUT_MS, DEFAULT_LONG_TIMEOUT_MS),
  };
}

/** Rotas que podem demorar mais que o normal (SEFAZ). */
const LONG_PATHS = ["/nfce/emitir", "/nfce/cancelar"];

export function timeoutFor(config: ServerConfig, path: string): number {
  return LONG_PATHS.includes(path) ? config.longTimeoutMs : config.timeoutMs;
}
