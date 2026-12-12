import { CODIGO_TEF_JA_CANCELADA, type ErroAgenteTef } from "@easypdv/shared";

/**
 * Tradução dos status intermediários do agente TEF (porta de `traduzirMensagemTEF`,
 * `delphiApi.ts:132-180`). Status desconhecido volta como veio.
 */
const MENSAGENS: Record<string, string | { pagamento: string; cancelamento: string }> = {
  STARTING_TRANSACTION: { pagamento: "Iniciando transação...", cancelamento: "Iniciando cancelamento..." },
  CHARGING_TABLES: "Carregando configurações do terminal...",
  CHECK_CARD_EVENT: "Insira ou aproxime o cartão...",
  WAITING_CARD_EVENT: "Aguardando leitura do cartão...",
  WAITING_TYPED_CARD: "Digite os dados do cartão...",
  GETTING_PIN: "Digite a senha no pinpad...",
  PROCESSING_ONLINE: "Comunicando com a operadora...",
  PROCESSING_REVERSION: "Processando reversão...",
  WAITING_REMOVE_CARD: "Retire o cartão do terminal...",
  FINISHING_TRANSACTION: { pagamento: "Finalizando transação...", cancelamento: "Finalizando cancelamento..." },
  FINISHED: { pagamento: "Transação finalizada!", cancelamento: "Cancelamento finalizado!" },
  CONFIRMING: "Confirmando operação...",
  WAITING_CARD: "Aguardando cartão...",
  READING_CARD: "Lendo cartão...",
  CARD_READ: "Cartão lido com sucesso!",
  SELECTING_APPLICATION: "Selecionando aplicação...",
  PROCESSING: { pagamento: "Processando pagamento...", cancelamento: "Processando cancelamento..." },
  APPROVED: "Operação aprovada!",
  DECLINED: "Operação negada",
  ERROR: "Erro na operação",
  CANCELLED: "Operação cancelada",
  TIMEOUT: "Tempo esgotado",
  WAITING_PIN: "Aguardando senha...",
  PIN_OK: "Senha confirmada!",
  CONNECTING: "Conectando ao servidor...",
  SENDING: "Enviando dados...",
  RECEIVING: "Recebendo resposta...",
  PRINT_RECEIPT: "Imprimindo comprovante...",
  REMOVE_CARD: "Retire o cartão...",
  CARD_REMOVED: "Cartão removido!",
  WAITING_SIGNATURE: "Aguardando assinatura...",
  SIGNATURE_OK: "Assinatura confirmada!",
  CANCELING: "Cancelando transação...",
  REVERTING: "Revertendo transação...",
  CANCELLATION_APPROVED: "Cancelamento aprovado!",
  CANCELLATION_DECLINED: "Cancelamento negado",
  VALIDATING_NSU: "Validando NSU da transação...",
  SEARCHING_TRANSACTION: "Localizando transação...",
};

export function traduzirMensagemTEF(status: string, cancelamento = false): string {
  const m = MENSAGENS[status];
  if (!m) return status;
  if (typeof m === "string") return m;
  return cancelamento ? m.cancelamento : m.pagamento;
}

type ErroQualquer = ErroAgenteTef | string | null | undefined;

/** Texto legível de uma lista de erros do agente (`description` > `message` > código). */
export function mensagemDosErros(erros: ReadonlyArray<ErroQualquer> | null | undefined, padrao: string): string {
  const textos = (erros ?? [])
    .map((e) => {
      if (!e) return "";
      if (typeof e === "string") return e;
      return e.description || e.message || (e.errorCode !== undefined ? `Erro ${e.errorCode}` : e.code !== undefined ? `Erro ${e.code}` : "");
    })
    .filter((t) => t.trim() !== "");
  return textos.length ? textos.join(", ") : padrao;
}

/** Erro `-1950` ou texto "JÁ CANCELADA": a transação já estava cancelada (tratado como sucesso). */
export function ehErroJaCancelada(erros: ReadonlyArray<ErroAgenteTef> | null | undefined): boolean {
  return (erros ?? []).some((e) => {
    const codigo = Number(e.code ?? e.errorCode);
    if (codigo === CODIGO_TEF_JA_CANCELADA) return true;
    const texto = `${e.description ?? ""} ${e.message ?? ""}`.toUpperCase();
    return texto.includes("JÁ CANCELADA") || texto.includes("JA CANCELADA");
  });
}
