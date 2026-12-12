import type { TefFinalizarTransacaoRequisicaoEntrada } from "@easypdv/shared";
import { mesmoNsu } from "./nsu";

/**
 * Transação APROVADA no cartão cujo pagamento ainda não foi gravado no backend.
 * Fica no `localStorage` até ser registrada ou desfeita: recarregar a página, fechar o diálogo
 * ou perder a rede não perde o NSU (decisoes.md item 7). O token do agente NÃO é guardado.
 */
export interface RegistroTefPendente {
  versao: 1;
  criadoEm: string;
  nsu: string;
  /** Corpo pronto do `POST /venda/tef/finalizar-transacao` (inclui o `tef_payload` inteiro). */
  requisicao: TefFinalizarTransacaoRequisicaoEntrada & { N_ControleCaixa: number; N_CodigoCupom: number; valor: number };
  /** Se a confirmação no agente deu certo (define se o desfazer é cancelamento ou reversal). */
  confirmadoNoAgente: boolean;
}

export const CHAVE_REGISTRO_PENDENTE = "pdv_tef_registros_pendentes";
export const EVENTO_REGISTRO_PENDENTE = "pdv:tef-registros-pendentes";

function armazenamento(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function listarRegistrosPendentes(): RegistroTefPendente[] {
  const s = armazenamento();
  if (!s) return [];
  try {
    const lista = JSON.parse(s.getItem(CHAVE_REGISTRO_PENDENTE) ?? "[]") as unknown;
    return Array.isArray(lista) ? (lista as RegistroTefPendente[]).filter((r) => r?.versao === 1 && !!r.nsu) : [];
  } catch {
    return [];
  }
}

function gravar(lista: RegistroTefPendente[]) {
  const s = armazenamento();
  if (!s) return;
  if (lista.length) s.setItem(CHAVE_REGISTRO_PENDENTE, JSON.stringify(lista));
  else s.removeItem(CHAVE_REGISTRO_PENDENTE);
  window.dispatchEvent(new Event(EVENTO_REGISTRO_PENDENTE));
}

/** Insere ou substitui (pelo NSU). */
export function salvarRegistroPendente(registro: RegistroTefPendente) {
  gravar([...listarRegistrosPendentes().filter((r) => !mesmoNsu(r.nsu, registro.nsu)), registro]);
}

export function removerRegistroPendente(nsu: string) {
  gravar(listarRegistrosPendentes().filter((r) => !mesmoNsu(r.nsu, nsu)));
}

export function registrosPendentesDaVenda(nControleCaixa: number, nCodigoCupom: number): RegistroTefPendente[] {
  return listarRegistrosPendentes().filter(
    (r) => Number(r.requisicao.N_ControleCaixa) === nControleCaixa && Number(r.requisicao.N_CodigoCupom) === nCodigoCupom,
  );
}
