/*
 * Nomes dos cookies do PDV, fonte única para o proxy, o BFF e o navegador.
 * Sem "server-only" nem APIs do Node: o proxy.ts roda no runtime de middleware e o
 * cookie do terminal é lido e gravado pelo navegador.
 */

/** JWT do operador emitido pela API Nest. httpOnly: o navegador nunca o lê. */
export const SESSION_COOKIE = "pdv_at";

/** Código do terminal configurado nesta máquina. Não é segredo (não é httpOnly). */
export const TERMINAL_COOKIE = "pdv_terminal";
