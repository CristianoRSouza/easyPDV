export const BALANCA = Symbol("BALANCA");

/** Porta da balança. CONTRATO em docs/api-convencoes.md. */
export interface Balanca {
  lerPeso(): Promise<{ peso: number; unidade: "kg" }>;
}
