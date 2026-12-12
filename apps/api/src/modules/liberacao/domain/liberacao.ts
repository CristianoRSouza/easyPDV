/**
 * Regras puras da liberação por senha (decisoes.md item 8, banco.md `release_authorizations`).
 */

/** Operação usada quando o front legado não manda `codigo_operacao` (o único uso dele é o 26). */
export const OPERACAO_PADRAO_LEGADO = 26;

/**
 * Depois de quanto tempo sem login/validação o `/operador/ultimoacesso` pede a senha do próprio
 * operador de novo. O legado não documenta o prazo; 60 minutos é a escolha da V2.
 */
export const LIMITE_ULTIMO_ACESSO_MINUTOS = 60;

export const MSG_LIB = {
  /** O web reconhece este 403 e abre o pedido de senha (web: liberacao/lib/liberacao.ts). */
  exigeLiberacao: (operacao: string) => `Esta operação exige liberação por senha do supervisor (${operacao}).`,
  operacaoNaoEncontrada: (codigo: number) => `Operação protegida não encontrada: ${codigo}`,
  operadorSessaoNaoEncontrado: "Operador da sessão não encontrado.",
  terminalNaoEncontrado: (codigo: number) => `Terminal não encontrado: ${codigo}`,
  semLiberadores: "Nenhum operador ativo tem nível de acesso para liberar esta operação.",
  ultimoAcessoExpirado: "Último acesso expirado. Confirme a sua senha para continuar.",
  observacaoUltimoAcesso: "Confirmação de acesso do operador",
  exigeSenha: (operacao: string, nivel: string) => `A operação "${operacao}" exige liberação de ${nivel}.`,
  semSenha: "Operação liberada sem senha.",
  operadorNaoEncontrado: "Operador não encontrado.",
  operadorInativo: "Operador inativo.",
  senhaInvalida: "Senha inválida.",
  semPermissao: "Operador sem permissão para liberar esta operação.",
  acessoRevalidado: "Acesso confirmado.",
  etapa1Ok: "1ª etapa validada. Informe o segundo operador.",
  autorizada: (nome: string) => `Liberação autorizada por ${nome}.`,
  etapa1NaoEncontrada: "1ª etapa da liberação não encontrada. Refaça a liberação.",
  operadoresIguais: "Os operadores da 1ª e 2ª etapa devem ser diferentes!",
  // Uso (registrarUso)
  liberacaoNaoEncontrada: (id: number) => `Liberação não encontrada: ${id}`,
  outraOperacao: (id: number, codigo: number) => `A liberação ${id} não é da operação ${codigo}.`,
  outroTerminal: (id: number) => `A liberação ${id} é de outro terminal.`,
  outraVenda: (id: number) => `A liberação ${id} é de outra venda.`,
  jaUsada: (id: number) => `A liberação ${id} já foi usada.`,
  faltaEtapa2: (id: number) => `A liberação ${id} exige a 2ª etapa (dupla liberação).`,
} as const;

export function precisaRevalidarAcesso(ultimoAcesso: Date | null, agora: Date, limiteMinutos = LIMITE_ULTIMO_ACESSO_MINUTOS): boolean {
  if (!ultimoAcesso) return true;
  return agora.getTime() - ultimoAcesso.getTime() > limiteMinutos * 60_000;
}

/** Dupla liberação vale, exceto quando o 1º autorizador tem `skip_double_release`. */
export function exigeSegundaEtapa(operacaoDupla: boolean, autorizadorDispensaDupla: boolean): boolean {
  return operacaoDupla && !autorizadorDispensaDupla;
}

export type ResultadoSenha = { autorizado: true } | { autorizado: false; mensagem: string };

/** Confere o operador digitado: existe → ativo → senha → nível (rank) suficiente. */
export function avaliarAutorizador(
  op: { is_active: boolean; access_level_rank: number } | null,
  senhaOk: boolean,
  rankExigido: number | null,
): ResultadoSenha {
  if (!op) return { autorizado: false, mensagem: MSG_LIB.operadorNaoEncontrado };
  if (!op.is_active) return { autorizado: false, mensagem: MSG_LIB.operadorInativo };
  if (!senhaOk) return { autorizado: false, mensagem: MSG_LIB.senhaInvalida };
  if (rankExigido != null && op.access_level_rank < rankExigido) return { autorizado: false, mensagem: MSG_LIB.semPermissao };
  return { autorizado: true };
}

/** Registro de liberação como o serviço o lê (ids internos). */
export interface Liberacao {
  id: number;
  stage: 1 | 2;
  first_stage_authorization_id: number | null;
  operation_code: number;
  double_release: boolean;
  terminal_code: number;
  sale_id: number | null;
  authorized_by_operator_id: number;
  authorizer_skips_double: boolean;
  used_at: Date | null;
  has_second_stage: boolean;
}

/** A etapa 1 pode receber a etapa 2? Devolve a mensagem de recusa ou `null`. */
export function recusaDaSegundaEtapa(
  etapa1: Liberacao | null,
  p: { codigoOperacao: number; terminalCode: number; autorizadorEtapa2Id: number },
): string | null {
  if (!etapa1 || etapa1.stage !== 1 || etapa1.used_at || etapa1.has_second_stage) return MSG_LIB.etapa1NaoEncontrada;
  if (etapa1.operation_code !== p.codigoOperacao || etapa1.terminal_code !== p.terminalCode) return MSG_LIB.etapa1NaoEncontrada;
  if (etapa1.authorized_by_operator_id === p.autorizadorEtapa2Id) return MSG_LIB.operadoresIguais;
  return null;
}

/**
 * A liberação pode ser consumida pela rota protegida? Devolve `{ msg, status }` da recusa ou `null`.
 * 404 se não existe; 409 para todo conflito de estado (outra operação/terminal/venda, já usada,
 * dupla incompleta).
 */
export function recusaDoUso(
  lib: Liberacao | null,
  id: number,
  p: { codigoOperacao: number; terminalCode: number; saleId?: number | null },
): { msg: string; status: number } | null {
  if (!lib) return { msg: MSG_LIB.liberacaoNaoEncontrada(id), status: 404 };
  if (lib.operation_code !== p.codigoOperacao) return { msg: MSG_LIB.outraOperacao(id, p.codigoOperacao), status: 409 };
  if (lib.terminal_code !== p.terminalCode) return { msg: MSG_LIB.outroTerminal(id), status: 409 };
  if (lib.used_at) return { msg: MSG_LIB.jaUsada(id), status: 409 };
  if (lib.stage === 1 && exigeSegundaEtapa(lib.double_release, lib.authorizer_skips_double)) {
    return { msg: MSG_LIB.faltaEtapa2(id), status: 409 };
  }
  if (lib.sale_id != null && p.saleId != null && lib.sale_id !== p.saleId) return { msg: MSG_LIB.outraVenda(id), status: 409 };
  return null;
}
