import { ApiError } from "@/shared/http/api-error";

export type Resultado<T> = { ok: true; dados: T } | { ok: false; mensagem: string };

export interface OpcoesRetentativa {
  /** Total de tentativas (padrão 3). */
  tentativas?: number;
  /** Espera antes da 2ª, 3ª... tentativa (ms). O último valor se repete. */
  esperasMs?: number[];
}

/** Esperas padrão entre tentativas (ms). Mutável só para os testes. */
export const CONFIG_RETENTATIVA = { esperasMs: [800, 2000] };

const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Repete uma chamada ao backend até dar certo. Usada no `finalizar-transacao`, que é
 * idempotente por NSU (decisoes.md item 7): repetir nunca duplica o pagamento.
 * Exceção de infraestrutura vira `{ ok:false }`; 401 (sessão expirada) não é repetido.
 */
export async function comRetentativa<T>(fn: () => Promise<Resultado<T>>, opcoes: OpcoesRetentativa = {}): Promise<Resultado<T>> {
  const total = Math.max(1, opcoes.tentativas ?? 3);
  const esperas = opcoes.esperasMs ?? CONFIG_RETENTATIVA.esperasMs;
  let ultimo: Resultado<T> = { ok: false, mensagem: "Falha ao comunicar com o servidor." };
  for (let i = 0; i < total; i++) {
    if (i > 0) {
      const ms = esperas[Math.min(i - 1, esperas.length - 1)] ?? 0;
      if (ms > 0) await esperar(ms);
    }
    try {
      ultimo = await fn();
      if (ultimo.ok) return ultimo;
    } catch (erro) {
      ultimo = { ok: false, mensagem: erro instanceof Error ? erro.message : "Falha ao comunicar com o servidor." };
      if (erro instanceof ApiError && erro.status === 401) return ultimo;
    }
  }
  return ultimo;
}
