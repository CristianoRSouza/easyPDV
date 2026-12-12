/** Mensagens do `AuthController.pas` (comparadas/exibidas pelo front legado). */
export const MSG_AUTH = {
  codigoNaoInformado: "Código do usuário não informado",
  naoEncontrado: "Usuário não encontrado",
  inativo: "Usuário inativo",
  senhaInvalida: "Senha inválida",
  terminalNaoEncontrado: (codigo: number) => `Terminal não encontrado: ${codigo}`,
  terminalInativo: (codigo: number) => `Terminal inativo: ${codigo}`,
} as const;

/** `:codigo` do `/auth/usuario` chega como texto do teclado: só inteiro positivo vale. */
export function codigoDoOperador(texto: string): number | null {
  const t = texto.trim();
  if (!/^\d{1,9}$/.test(t)) return null;
  const n = Number(t);
  return n > 0 ? n : null;
}

export type ResultadoLogin =
  | { tipo: "nao-encontrado" }
  | { tipo: "inativo" }
  | { tipo: "senha-invalida" }
  | { tipo: "ok" };

/** Ordem de checagem do legado: existe → ativo → senha. */
export function avaliarLogin(op: { is_active: boolean } | null, senhaOk: boolean): ResultadoLogin {
  if (!op) return { tipo: "nao-encontrado" };
  if (!op.is_active) return { tipo: "inativo" };
  if (!senhaOk) return { tipo: "senha-invalida" };
  return { tipo: "ok" };
}
