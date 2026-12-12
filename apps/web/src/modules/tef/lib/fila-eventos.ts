import type { TefEventosRequisicaoEntrada } from "@easypdv/shared";

/**
 * Eventos de auditoria do TEF que não chegaram ao backend (`POST /tef/eventos`). Ficam no
 * `localStorage` e são reenviados no próximo registro bem-sucedido ou ao abrir o
 * Administrativo TEF — a operação no pinpad já aconteceu e não pode sumir da auditoria.
 */
export const CHAVE_FILA_EVENTOS = "pdv_tef_eventos_pendentes";
const MAX_FILA = 200;

function armazenamento(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function lerFilaEventos(): TefEventosRequisicaoEntrada[] {
  const s = armazenamento();
  if (!s) return [];
  try {
    const lista = JSON.parse(s.getItem(CHAVE_FILA_EVENTOS) ?? "[]") as unknown;
    return Array.isArray(lista) ? (lista as TefEventosRequisicaoEntrada[]) : [];
  } catch {
    return [];
  }
}

export function gravarFilaEventos(lista: TefEventosRequisicaoEntrada[]) {
  const s = armazenamento();
  if (!s) return;
  if (lista.length) s.setItem(CHAVE_FILA_EVENTOS, JSON.stringify(lista.slice(-MAX_FILA)));
  else s.removeItem(CHAVE_FILA_EVENTOS);
}

export function enfileirarEvento(evento: TefEventosRequisicaoEntrada) {
  gravarFilaEventos([...lerFilaEventos(), evento]);
}
