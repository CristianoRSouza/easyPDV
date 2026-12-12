/** Dados do cheque digitados no passo 3 (formas 2 e 3). */
export interface DadosCheque {
  banco: string;
  comp: string;
  agencia: string;
  agenciaD: string;
  c1: string;
  conta: string;
  c2: string;
  numero: string;
  c3: string;
}

export const CHEQUE_VAZIO: DadosCheque = { banco: "", comp: "018", agencia: "", agenciaD: "", c1: "", conta: "", c2: "", numero: "", c3: "" };

export type ModoContaCheque = "inserindo" | "editando" | "selecionado";

/** Modo da tela → `StatusConta` do `/venda/formapagto/add`. */
export function statusContaDoModo(modo: ModoContaCheque): "INSERT" | "UPDATE" | "BROWSE" {
  if (modo === "inserindo") return "INSERT";
  if (modo === "editando") return "UPDATE";
  return "BROWSE";
}

const OBRIGATORIOS: Array<[keyof DadosCheque, string]> = [
  ["banco", "Banco"],
  ["comp", "Comp"],
  ["agencia", "Agência"],
  ["agenciaD", "Dígito da Agência"],
  ["c1", "C1"],
  ["conta", "Conta"],
  ["c2", "C2"],
  ["numero", "Número do Cheque"],
  ["c3", "C3"],
];

/**
 * Campos obrigatórios vazios (nomes para a mensagem). No legado esta lista estava duplicada no
 * "Confirmar" e no "Confirmar com restrição"; aqui é uma função só.
 */
export function camposChequeFaltando(cheque: DadosCheque): string[] {
  return OBRIGATORIOS.filter(([campo]) => !String(cheque[campo] ?? "").trim()).map(([, nome]) => nome);
}
