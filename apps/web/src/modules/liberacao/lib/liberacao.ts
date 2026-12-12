import type { OperadorLiberador } from "@easypdv/shared";

/** Operações protegidas (docs/banco.md): 26 crédito; 30, 31 e 32 criadas na V2. */
export const OPERACAO = {
  LIBERACAO_CREDITO: 26,
  CANCELAR_VENDA: 30,
  ESTORNAR_ITEM: 31,
  DESCONTO_ACIMA_TETO: 32,
} as const;

const RE_PEDE_LIBERACAO = /libera[cç][aã]o|senha|autoriza[cç][aã]o|supervisor/i;

/**
 * A API pede liberação numa rota protegida (decisoes.md item 8)? O contrato não fixa um código
 * próprio, então vale: `success:false` com status 403, ou mensagem falando em liberação/senha.
 */
export function pedeLiberacao(resposta: unknown): string | null {
  if (!resposta || typeof resposta !== "object") return null;
  const r = resposta as Record<string, unknown>;
  if (r.success !== false) return null;
  const status = r.statusCode ?? r.statuscode;
  const msg = [r.msgErro, r.msgerro, r.erro, r.error].find((m): m is string => typeof m === "string" && m.trim() !== "") ?? "";
  if (status === 403 || RE_PEDE_LIBERACAO.test(msg)) return msg || "Operação exige liberação por senha.";
  return null;
}

/** Dupla liberação: a operação exige e o operador escolhido não está dispensado. */
export const exigeDupla = (ativaduplliberacao: string | undefined, operador: OperadorLiberador | undefined) =>
  ativaduplliberacao === "S" && operador?.str_desativar_dupla_liberacao !== "S";

/** `id_liberacao` sai da API como string; o contrato do diálogo entrega número ou `null`. */
export function idLiberacaoNumero(id: string | number | undefined | null): number | null {
  if (id === undefined || id === null || id === "") return null;
  const n = Number(id);
  return Number.isFinite(n) && n > 0 ? n : null;
}
