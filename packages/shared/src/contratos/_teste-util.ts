/** Utilitários dos testes de contrato (não exportado pelo pacote). */
import { expect } from "vitest";
import type { z } from "zod";

/** Afirma que o valor passa e devolve a saída já transformada. */
export function aceita<S extends z.ZodType>(schema: S, valor: unknown): z.output<S> {
  const r = schema.safeParse(valor);
  if (!r.success) {
    throw new Error(`Esperava aceitar, mas recusou: ${JSON.stringify(r.error.issues, null, 2)}`);
  }
  return r.data;
}

/** Afirma que o valor é recusado; opcionalmente, que o erro cita `caminho`. */
export function recusa(schema: z.ZodType, valor: unknown, caminho?: string): void {
  const r = schema.safeParse(valor);
  expect(r.success, `Esperava recusar: ${JSON.stringify(valor)}`).toBe(false);
  if (caminho && !r.success) {
    const caminhos = r.error.issues.map((i) => i.path.join("."));
    expect(caminhos).toContain(caminho);
  }
}

/** Copia o objeto sem a chave informada (para testar campo obrigatório). */
export function sem<T extends object>(obj: T, chave: keyof T): Omit<T, typeof chave> {
  const copia = { ...obj };
  delete copia[chave];
  return copia;
}
