/**
 * Rotas do backend do TEF (`/venda/tef/*` e `POST /tef/eventos`), via BFF (`apiClient`).
 * Família C: `{ success, statuscode, msgerro, ... }`. Erro de negócio vem no corpo (não lança);
 * falha de infraestrutura (rede, BFF, 401) lança `ApiError`.
 */
import {
  pinpadBody,
  ROTAS,
  type PinpadBody,
  type TefAtivarPinpadErro,
  type TefAtivarPinpadResposta,
  type TefCancelarTransacaoErro,
  type TefCancelarTransacaoRequisicaoEntrada,
  type TefCancelarTransacaoResposta,
  type TefEventosErro,
  type TefEventosRequisicaoEntrada,
  type TefEventosResposta,
  type TefFinalizarTransacaoErro,
  type TefFinalizarTransacaoRequisicaoEntrada,
  type TefFinalizarTransacaoResposta,
  type TefReimprimirComprovanteErro,
  type TefReimprimirComprovanteRequisicaoEntrada,
  type TefReimprimirComprovanteResposta,
} from "@easypdv/shared";
import { apiClient } from "@/shared/http/api-client";

export type ResultadoBackend<T> = { ok: true; dados: T } | { ok: false; mensagem: string };

function mensagemDe(corpo: unknown, padrao: string): string {
  const c = corpo as { msgerro?: unknown; erro?: unknown } | null;
  for (const v of [c?.msgerro, c?.erro]) if (typeof v === "string" && v.trim()) return v;
  return padrao;
}

// ---------------------------------------------------------------------------
// POST /venda/tef/ativar-pinpad
// ---------------------------------------------------------------------------

export interface CredenciaisPinpad {
  titulo: string;
  /** Credencial do agente (vai crua no header `Authorization`). Fica só em memória. */
  token: string;
  pinpadBody: PinpadBody;
}

export async function ativarPinpad(entrada: { codigo_terminal: number; CodigoLoja: number }): Promise<ResultadoBackend<CredenciaisPinpad>> {
  const corpo = await apiClient.post<TefAtivarPinpadResposta | TefAtivarPinpadErro>(ROTAS.tefAtivarPinpad.caminho, entrada);
  if (!corpo?.success) return { ok: false, mensagem: mensagemDe(corpo, "Erro ao obter configuração TEF") };
  const r = ROTAS.tefAtivarPinpad.resposta.safeParse(corpo);
  if (!r.success) return { ok: false, mensagem: "Configuração do pinpad inválida (verifique o cadastro do TEF do terminal)." };
  const body = pinpadBody.parse(JSON.parse(r.data.pinpad_body));
  return { ok: true, dados: { titulo: r.data.titulo_solucao_tef || "Solução TEF", token: r.data.aditum_token, pinpadBody: body } };
}

// ---------------------------------------------------------------------------
// POST /venda/tef/finalizar-transacao — cria o pagamento (idempotente por NSU)
// ---------------------------------------------------------------------------

export async function finalizarTransacao(
  entrada: TefFinalizarTransacaoRequisicaoEntrada,
): Promise<ResultadoBackend<TefFinalizarTransacaoResposta>> {
  const corpo = await apiClient.post<TefFinalizarTransacaoResposta | TefFinalizarTransacaoErro>(ROTAS.tefFinalizarTransacao.caminho, entrada);
  if (!corpo?.success) return { ok: false, mensagem: mensagemDe(corpo, "Erro ao registrar a transação TEF.") };
  return { ok: true, dados: corpo };
}

// ---------------------------------------------------------------------------
// POST /venda/tef/cancelar-transacao
// ---------------------------------------------------------------------------

export async function cancelarTransacaoBackend(
  entrada: TefCancelarTransacaoRequisicaoEntrada,
): Promise<ResultadoBackend<TefCancelarTransacaoResposta>> {
  const corpo = await apiClient.post<TefCancelarTransacaoResposta | TefCancelarTransacaoErro>(ROTAS.tefCancelarTransacao.caminho, entrada);
  if (!corpo?.success) return { ok: false, mensagem: mensagemDe(corpo, "Erro ao gravar o cancelamento TEF.") };
  return { ok: true, dados: corpo };
}

// ---------------------------------------------------------------------------
// POST /venda/tef/reimprimir-comprovante — sucesso exige `success` E `reimpressao_ok`
// ---------------------------------------------------------------------------

export async function reimprimirComprovante(
  entrada: TefReimprimirComprovanteRequisicaoEntrada,
): Promise<ResultadoBackend<TefReimprimirComprovanteResposta>> {
  const corpo = await apiClient.post<TefReimprimirComprovanteResposta | TefReimprimirComprovanteErro>(
    ROTAS.tefReimprimirComprovante.caminho,
    entrada,
  );
  if (!corpo?.success || !corpo.reimpressao_ok) return { ok: false, mensagem: mensagemDe(corpo, "Erro ao reimprimir comprovante") };
  return { ok: true, dados: corpo };
}

// ---------------------------------------------------------------------------
// POST /tef/eventos — auditoria (decisoes.md item 7)
// ---------------------------------------------------------------------------

export async function registrarEventoTef(entrada: TefEventosRequisicaoEntrada): Promise<ResultadoBackend<TefEventosResposta>> {
  const corpo = await apiClient.post<TefEventosResposta | TefEventosErro>(ROTAS.tefEventos.caminho, entrada);
  if (!corpo?.success) return { ok: false, mensagem: mensagemDe(corpo, "Erro ao registrar o evento TEF.") };
  return { ok: true, dados: corpo };
}
