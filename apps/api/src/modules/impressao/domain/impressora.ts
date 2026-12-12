export const IMPRESSORA = Symbol("IMPRESSORA");

/** Porta da impressora de cupom. CONTRATO em docs/api-convencoes.md. */
export interface Impressora {
  imprimir(p: { titulo: string; linhas: string[]; terminalCode: number }): Promise<void>;
}
