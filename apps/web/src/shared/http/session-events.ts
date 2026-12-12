export const SESSION_EXPIRED_EVENT = "pdv:sessao-expirada";

export function notifySessionExpired(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}
