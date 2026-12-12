/** Regras puras do caixa (sessão de caixa por terminal). */

export const MSG_CAIXA = {
  terminalNaoEncontrado: (codigo: number) => `Terminal não encontrado: ${codigo}`,
  terminalInativo: (codigo: number) => `Terminal inativo: ${codigo}`,
  jaAberto: (nome: string) => `Já existe caixa aberto hoje para o terminal ${nome}.`,
  operadorInvalido: "Operador não encontrado ou inativo.",
  operadorDiferente: "O operador informado não é o operador da sessão.",
} as const;

export type SituacaoDoCaixa = "nenhum" | "aberto-hoje" | "esquecido";

/**
 * O legado só considera aberto o caixa de HOJE (`d_abertura = CURRENT_DATE`). Uma sessão aberta
 * de dia anterior é "esquecida": para o `/caixa/status` conta como fechado e, ao abrir a próxima,
 * a API a encerra como `expired` (banco.md, escolha 3).
 */
export function situacaoDoCaixa(sessaoAberta: { business_date: string } | null, hoje: string): SituacaoDoCaixa {
  if (!sessaoAberta) return "nenhum";
  return sessaoAberta.business_date === hoje ? "aberto-hoje" : "esquecido";
}

/** Suprimento em reais → centavos inteiros (rejeita fração de centavo por arredondamento). */
export function reaisParaCentavos(reais: number): number {
  return Math.round(reais * 100);
}

export function centavosParaReais(centavos: number): number {
  return centavos / 100;
}
