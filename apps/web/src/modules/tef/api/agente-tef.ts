/**
 * Cliente do agente TEF local (Aditum), chamado DIRETO pelo navegador em
 * `https://localhost:4090/v2` — não passa pelo BFF (o CSP do `next.config.ts` libera o
 * `connect-src`). Ver `docs/inventario/tef-local.md` e `docs/web-tef.md`.
 *
 * Diferenças em relação ao `delphiApi.ts` legado:
 * - toda chamada tem timeout (o legado podia ficar pendurado para sempre);
 * - toda resposta é validada pelos esquemas de `@easypdv/shared`;
 * - o polling da autorização para em `charge != null` (o legado parava em `charge !== null`,
 *   o que encerrava na 1ª resposta quando o agente omitia `charge`);
 * - falhas de rede pontuais durante o polling não abandonam a transação de cara;
 * - nada de `console.log` do token ou da resposta.
 *
 * As funções nunca lançam por erro do agente: devolvem `{ ok: false, codigo, mensagem }`.
 * Só um `AbortSignal` cancelado pelo chamador interrompe (resultado `CANCELADO`).
 */
import {
  BASE_AGENTE_TEF,
  ROTAS_AGENTE_TEF,
  montarCaminho,
  type AgenteTefAutorizacaoRequisicao,
  type AgenteTefAutorizacaoResposta,
  type AgenteTefBuscaPorNsuResposta,
  type AgenteTefCancelamentoResposta,
  type AgenteTefPinpadInitRequisicao,
  type AgenteTefPinpadInitResposta,
  type AgenteTefPendentesResposta,
  type ChargeAgenteTef,
  type NomeRotaAgenteTef,
} from "@easypdv/shared";
import type { z } from "zod";
import { ehErroJaCancelada, mensagemDosErros, traduzirMensagemTEF } from "../lib/mensagens";
import { nsuNoveDigitos, somenteDigitosNsu } from "../lib/nsu";

/** Valores padrão (o polling repete a cada 1 s, até 120 vezes = 2 min, como o legado). */
export const CONFIG_AGENTE_TEF = {
  baseUrl: BASE_AGENTE_TEF as string,
  timeoutMs: 30_000,
  /** A carga de tabelas (`/pinpad/init`) pode demorar. */
  timeoutInitMs: 120_000,
  intervaloMs: 1_000,
  maxTentativas: 120,
  /** Falhas de rede SEGUIDAS toleradas durante um polling antes de desistir. */
  falhasSeguidasMax: 3,
};

export type CodigoFalhaAgente =
  | "REDE"
  | "TIMEOUT"
  | "HTTP"
  | "RESPOSTA_INVALIDA"
  | "CANCELADO"
  | "NAO_APROVADA"
  | "APROVADA_SEM_NSU"
  | "COMUNICACAO_PERDIDA"
  | "NAO_ENCONTRADA"
  | "ERRO_AGENTE";

export type ResultadoAgente<T> =
  | { ok: true; dados: T }
  | { ok: false; codigo: CodigoFalhaAgente; mensagem: string; resposta?: unknown };

export interface OpcoesAgente {
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface OpcoesPolling extends OpcoesAgente {
  intervaloMs?: number;
  maxTentativas?: number;
  /** Status cru do agente e a mensagem já traduzida para PT-BR. */
  onStatus?: (status: string, mensagem: string) => void;
}

export const MENSAGEM_AGENTE_INACESSIVEL =
  "Não foi possível comunicar com o agente TEF (https://localhost:4090). Verifique se o serviço está em execução e se o certificado foi aceito neste navegador.";
const MENSAGEM_TIMEOUT = "O agente TEF não respondeu a tempo.";
const MENSAGEM_RESPOSTA_INVALIDA = "Resposta inesperada do agente TEF.";
export const MENSAGEM_COMUNICACAO_PERDIDA =
  "A comunicação com o agente TEF caiu durante a transação. Consulte as transações pendentes antes de cobrar de novo.";

class FalhaAgente extends Error {
  constructor(
    readonly codigo: CodigoFalhaAgente,
    message: string,
    readonly resposta?: unknown,
  ) {
    super(message);
    this.name = "FalhaAgente";
  }
}

const falha = (codigo: CodigoFalhaAgente, mensagem: string, resposta?: unknown) =>
  ({ ok: false, codigo, mensagem, resposta }) as const;

function deErro(erro: unknown): { ok: false; codigo: CodigoFalhaAgente; mensagem: string; resposta?: unknown } {
  if (erro instanceof FalhaAgente) return falha(erro.codigo, erro.message, erro.resposta);
  return falha("REDE", MENSAGEM_AGENTE_INACESSIVEL);
}

interface RespostaCrua {
  http: number;
  ok: boolean;
  corpo: unknown;
}

interface Chamada extends OpcoesAgente {
  params?: Record<string, string>;
  query?: Record<string, string | number>;
  body?: unknown;
}

/** Uma requisição ao agente, com timeout e cancelamento. Lança `FalhaAgente` em rede/timeout. */
async function chamar(rota: NomeRotaAgenteTef, token: string, chamada: Chamada = {}): Promise<RespostaCrua> {
  const def = ROTAS_AGENTE_TEF[rota];
  let url = `${CONFIG_AGENTE_TEF.baseUrl}${montarCaminho(def.caminho, chamada.params)}`;
  if (chamada.query) {
    const qs = new URLSearchParams(Object.entries(chamada.query).map(([k, v]) => [k, String(v)]));
    url += `?${qs.toString()}`;
  }
  if (chamada.signal?.aborted) throw new FalhaAgente("CANCELADO", "Operação cancelada.");

  const controle = new AbortController();
  let estourou = false;
  const timer = setTimeout(() => {
    estourou = true;
    controle.abort();
  }, chamada.timeoutMs ?? CONFIG_AGENTE_TEF.timeoutMs);
  const repassar = () => controle.abort();
  chamada.signal?.addEventListener("abort", repassar, { once: true });

  // Token cru, sem "Bearer" (exigência do agente). Nunca vai para log.
  const headers: Record<string, string> = { Authorization: token, accept: "application/json" };
  if (chamada.body !== undefined) headers["content-type"] = "application/json";

  try {
    const resposta = await fetch(url, {
      method: def.metodo,
      headers,
      cache: "no-store",
      body: chamada.body === undefined ? undefined : JSON.stringify(chamada.body),
      signal: controle.signal,
    });
    const texto = await resposta.text();
    let corpo: unknown = null;
    if (texto.trim()) {
      try {
        corpo = JSON.parse(texto);
      } catch {
        if (resposta.ok) throw new FalhaAgente("RESPOSTA_INVALIDA", MENSAGEM_RESPOSTA_INVALIDA);
        corpo = null;
      }
    }
    return { http: resposta.status, ok: resposta.ok, corpo };
  } catch (erro) {
    if (erro instanceof FalhaAgente) throw erro;
    if (estourou) throw new FalhaAgente("TIMEOUT", MENSAGEM_TIMEOUT);
    if (chamada.signal?.aborted) throw new FalhaAgente("CANCELADO", "Operação cancelada.");
    throw new FalhaAgente("REDE", MENSAGEM_AGENTE_INACESSIVEL);
  } finally {
    clearTimeout(timer);
    chamada.signal?.removeEventListener("abort", repassar);
  }
}

/** Valida o corpo pelo esquema do shared. HTTP de erro sem corpo reconhecível vira `HTTP`. */
function validar<S extends z.ZodType>(esquema: S, crua: RespostaCrua): z.infer<S> {
  const r = esquema.safeParse(crua.corpo);
  if (r.success) return r.data;
  if (!crua.ok) {
    const erros = (crua.corpo as { errors?: unknown })?.errors;
    const msg = Array.isArray(erros) ? mensagemDosErros(erros as never[], "") : "";
    throw new FalhaAgente("HTTP", msg || `O agente TEF recusou a operação (HTTP ${crua.http}).`, crua.corpo);
  }
  throw new FalhaAgente("RESPOSTA_INVALIDA", MENSAGEM_RESPOSTA_INVALIDA, crua.corpo);
}

function esperar(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (ms <= 0) return resolve();
    const t = setTimeout(() => {
      signal?.removeEventListener("abort", aoAbortar);
      resolve();
    }, ms);
    const aoAbortar = () => {
      clearTimeout(t);
      reject(new FalhaAgente("CANCELADO", "Operação cancelada."));
    };
    signal?.addEventListener("abort", aoAbortar, { once: true });
  });
}

// ---------------------------------------------------------------------------
// GET /v2/status
// ---------------------------------------------------------------------------

export interface StatusPinpad {
  /** `status` "Initialized" ou "Ok". */
  inicializado: boolean;
  status: string;
  paymentInProgress: boolean;
  modelo: string;
  /** Com `terminalInfo`: dá para pular o init (regra do legado). */
  temTerminal: boolean;
}

export async function consultarStatus(token: string, opcoes: OpcoesAgente = {}): Promise<ResultadoAgente<StatusPinpad>> {
  try {
    const r = validar(ROTAS_AGENTE_TEF.status.resposta, await chamar("status", token, opcoes));
    if (r.errors?.length) return falha("ERRO_AGENTE", mensagemDosErros(r.errors, "Pinpad indisponível."), r);
    return {
      ok: true,
      dados: {
        inicializado: r.status === "Initialized" || r.status === "Ok",
        status: r.status,
        paymentInProgress: r.paymentInProgress === true,
        modelo: r.terminalInfo?.model ?? "",
        temTerminal: !!r.terminalInfo,
      },
    };
  } catch (e) {
    return deErro(e);
  }
}

// ---------------------------------------------------------------------------
// POST /v2/pinpad/init
// ---------------------------------------------------------------------------

export async function inicializarPinpad(
  token: string,
  corpo: AgenteTefPinpadInitRequisicao,
  opcoes: OpcoesAgente = {},
): Promise<ResultadoAgente<AgenteTefPinpadInitResposta>> {
  try {
    const r = validar(
      ROTAS_AGENTE_TEF.pinpadInit.resposta,
      await chamar("pinpadInit", token, { ...opcoes, body: corpo, timeoutMs: opcoes.timeoutMs ?? CONFIG_AGENTE_TEF.timeoutInitMs }),
    );
    if (!r.success) return falha("ERRO_AGENTE", mensagemDosErros(r.errors, "Erro ao inicializar o pinpad."), r);
    return { ok: true, dados: r };
  } catch (e) {
    return deErro(e);
  }
}

// ---------------------------------------------------------------------------
// POST /v2/charge/authorization (polling)
// ---------------------------------------------------------------------------

export interface AutorizacaoAprovada {
  /** Resposta INTEIRA do agente (vai como `tef_payload` no finalizar). */
  resposta: AgenteTefAutorizacaoResposta;
  charge: ChargeAgenteTef;
  nsu: string;
}

/**
 * Cobra no pinpad. A mesma requisição é repetida até a resposta final (o agente devolve o
 * status intermediário a cada chamada). Aprovada ⇔ `success` e `isApproved` com NSU.
 */
export async function autorizarPagamento(
  token: string,
  dados: AgenteTefAutorizacaoRequisicao,
  opcoes: OpcoesPolling = {},
): Promise<ResultadoAgente<AutorizacaoAprovada>> {
  const intervalo = opcoes.intervaloMs ?? CONFIG_AGENTE_TEF.intervaloMs;
  const max = opcoes.maxTentativas ?? CONFIG_AGENTE_TEF.maxTentativas;
  let falhasSeguidas = 0;
  let algumaResposta = false;

  try {
    for (let tentativa = 0; tentativa < max; tentativa++) {
      if (tentativa > 0) await esperar(intervalo, opcoes.signal);
      let r: AgenteTefAutorizacaoResposta;
      try {
        r = validar(ROTAS_AGENTE_TEF.autorizacao.resposta, await chamar("autorizacao", token, { ...opcoes, body: dados }));
        falhasSeguidas = 0;
        algumaResposta = true;
      } catch (e) {
        if (e instanceof FalhaAgente && e.codigo === "CANCELADO") throw e;
        falhasSeguidas++;
        if (falhasSeguidas >= CONFIG_AGENTE_TEF.falhasSeguidasMax) {
          return algumaResposta ? falha("COMUNICACAO_PERDIDA", MENSAGEM_COMUNICACAO_PERDIDA) : deErro(e);
        }
        continue;
      }

      if (r.status) opcoes.onStatus?.(r.status, traduzirMensagemTEF(r.status));

      const terminou = (r.errors?.length ?? 0) > 0 || r.charge != null || r.status === "FINISHED";
      if (!terminou) continue;

      const aprovada = r.success && (r.isApproved === true || r.charge?.isApproved === true);
      const nsu = somenteDigitosNsu(r.charge?.nsu);
      if (aprovada && r.charge && nsu) return { ok: true, dados: { resposta: r, charge: r.charge, nsu } };
      if (aprovada) {
        // Aprovada sem NSU: não dá para registrar nem desfazer automaticamente.
        return falha(
          "APROVADA_SEM_NSU",
          "O pinpad aprovou a transação, mas não informou o NSU. Consulte as transações pendentes no Administrativo TEF antes de cobrar de novo.",
          r,
        );
      }
      return falha("NAO_APROVADA", mensagemDosErros(r.errors, "Transação não aprovada"), r);
    }
    return falha(
      "TIMEOUT",
      "Tempo limite excedido aguardando o pinpad. Consulte as transações pendentes antes de cobrar de novo.",
    );
  } catch (e) {
    return deErro(e);
  }
}

// ---------------------------------------------------------------------------
// GET /v2/charge/confirmation/{nsu} — NSU sem padding
// ---------------------------------------------------------------------------

export async function confirmarTransacao(token: string, nsu: string, opcoes: OpcoesAgente = {}): Promise<ResultadoAgente<unknown>> {
  const n = somenteDigitosNsu(nsu);
  if (!n) return falha("ERRO_AGENTE", "NSU da transação não informado.");
  try {
    const crua = await chamar("confirmacao", token, { ...opcoes, params: { nsu: n } });
    const r = ROTAS_AGENTE_TEF.confirmacao.resposta.safeParse(crua.corpo ?? {});
    const corpo = r.success ? r.data : {};
    if (!crua.ok || corpo.errors?.length || corpo.confirmed === false || corpo.success === false) {
      return falha("ERRO_AGENTE", mensagemDosErros(corpo.errors, "Erro ao confirmar a transação."), crua.corpo);
    }
    return { ok: true, dados: crua.corpo };
  } catch (e) {
    return deErro(e);
  }
}

// ---------------------------------------------------------------------------
// Cancelamento e desfazimento (polling, mesmo formato de resposta)
// ---------------------------------------------------------------------------

export interface ResultadoCancelamento {
  resposta: AgenteTefCancelamentoResposta;
  /** Erro -1950 / "JÁ CANCELADA": a transação já estava cancelada (sucesso). */
  jaCancelada: boolean;
}

async function pollingCancelamento(
  rota: "cancelamento" | "desfazimento",
  token: string,
  nsu: string,
  opcoes: OpcoesPolling,
): Promise<ResultadoAgente<ResultadoCancelamento>> {
  const intervalo = opcoes.intervaloMs ?? CONFIG_AGENTE_TEF.intervaloMs;
  const max = opcoes.maxTentativas ?? CONFIG_AGENTE_TEF.maxTentativas;
  const padrao = rota === "cancelamento" ? "Erro ao cancelar a transação." : "Erro ao desfazer a transação.";
  let falhasSeguidas = 0;
  let algumaResposta = false;
  try {
    for (let tentativa = 0; tentativa < max; tentativa++) {
      if (tentativa > 0) await esperar(intervalo, opcoes.signal);
      let r: AgenteTefCancelamentoResposta;
      try {
        r = validar(ROTAS_AGENTE_TEF[rota].resposta, await chamar(rota, token, { ...opcoes, params: { nsu } }));
        falhasSeguidas = 0;
        algumaResposta = true;
      } catch (e) {
        if (e instanceof FalhaAgente && e.codigo === "CANCELADO") throw e;
        falhasSeguidas++;
        if (falhasSeguidas >= CONFIG_AGENTE_TEF.falhasSeguidasMax) {
          return algumaResposta ? falha("COMUNICACAO_PERDIDA", "A comunicação com o agente TEF caiu. Confira a transação antes de tentar de novo.") : deErro(e);
        }
        continue;
      }
      if (r.status) opcoes.onStatus?.(r.status, traduzirMensagemTEF(r.status, true));

      const jaCancelada = ehErroJaCancelada(r.errors);
      if (r.canceled === true || jaCancelada || r.charge?.isCanceled === true) {
        return { ok: true, dados: { resposta: r, jaCancelada } };
      }
      const temErros = (r.errors?.length ?? 0) > 0;
      if (r.status === "FINISHED") {
        // Desfazimento: FINISHED sem erro é sucesso (regra do legado, `delphiApi.ts:2326`).
        if (rota === "desfazimento" && !temErros) return { ok: true, dados: { resposta: r, jaCancelada: false } };
        return falha("ERRO_AGENTE", mensagemDosErros(r.errors, rota === "cancelamento" ? "Cancelamento não confirmado." : padrao), r);
      }
      if (temErros && r.status !== "PROCESSING") return falha("ERRO_AGENTE", mensagemDosErros(r.errors, padrao), r);
      if (r.charge && r.charge.isCanceled === false) return falha("ERRO_AGENTE", "Cancelamento não confirmado.", r);
    }
    return falha("TIMEOUT", "Tempo limite excedido aguardando o pinpad.");
  } catch (e) {
    return deErro(e);
  }
}

/**
 * `GET /v2/charge/cancelation/by-id/{nsu}`. `nsuNoveDigitos`: o cancelamento administrativo do
 * legado aplicava `padStart(9,'0')`; o do Checkout não. Mantemos cada um como era.
 */
export function cancelarTransacao(
  token: string,
  nsu: string,
  opcoes: OpcoesPolling & { nsuNoveDigitos?: boolean } = {},
): Promise<ResultadoAgente<ResultadoCancelamento>> {
  const n = opcoes.nsuNoveDigitos ? nsuNoveDigitos(nsu) : somenteDigitosNsu(nsu);
  if (!n) return Promise.resolve(falha("ERRO_AGENTE", "NSU da transação não informado."));
  return pollingCancelamento("cancelamento", token, n, opcoes);
}

/** `GET /v2/charge/reversal/by-nsu/{nsu}` — desfaz uma transação ainda não confirmada. */
export function desfazerTransacao(token: string, nsu: string, opcoes: OpcoesPolling = {}): Promise<ResultadoAgente<ResultadoCancelamento>> {
  const n = somenteDigitosNsu(nsu);
  if (!n) return Promise.resolve(falha("ERRO_AGENTE", "NSU da transação não informado."));
  return pollingCancelamento("desfazimento", token, n, opcoes);
}

// ---------------------------------------------------------------------------
// GET /v2/charge/by-nsu/{nsu9}
// ---------------------------------------------------------------------------

export async function buscarTransacaoPorNsu(
  token: string,
  nsu: string,
  opcoes: OpcoesAgente = {},
): Promise<ResultadoAgente<AgenteTefBuscaPorNsuResposta>> {
  const n = nsuNoveDigitos(nsu);
  if (!n) return falha("ERRO_AGENTE", "Informe o número do NSU.");
  try {
    const crua = await chamar("buscaPorNsu", token, { ...opcoes, params: { nsu: n } });
    const r = ROTAS_AGENTE_TEF.buscaPorNsu.resposta.safeParse(crua.corpo ?? {});
    if (r.success && r.data.nsu) return { ok: true, dados: r.data };
    const corpo = r.success ? r.data : {};
    const msg = mensagemDosErros(corpo.errors, "") || corpo.operatorMessage || "Transação não encontrada";
    return falha("NAO_ENCONTRADA", msg, crua.corpo);
  } catch (e) {
    return deErro(e);
  }
}

// ---------------------------------------------------------------------------
// GET /v2/charge/pending?currentPage=1&pageSize=5
// ---------------------------------------------------------------------------

export async function listarPendentes(
  token: string,
  opcoes: OpcoesAgente & { pagina?: number; tamanho?: number } = {},
): Promise<ResultadoAgente<ChargeAgenteTef[]>> {
  try {
    const crua = await chamar("pendentes", token, {
      ...opcoes,
      query: { currentPage: opcoes.pagina ?? 1, pageSize: opcoes.tamanho ?? 5 },
    });
    const r: AgenteTefPendentesResposta = validar(ROTAS_AGENTE_TEF.pendentes.resposta, crua);
    if (!r.success) return falha("ERRO_AGENTE", mensagemDosErros(r.errors, "Erro ao buscar transações pendentes."), r);
    return { ok: true, dados: r.charges };
  } catch (e) {
    return deErro(e);
  }
}

// ---------------------------------------------------------------------------
// GET /v2/pinpad/deactivation — corpo null; sucesso = HTTP 2xx
// ---------------------------------------------------------------------------

export async function desativarPinpad(token: string, opcoes: OpcoesAgente = {}): Promise<ResultadoAgente<null>> {
  try {
    const crua = await chamar("desativacao", token, opcoes);
    if (crua.ok) return { ok: true, dados: null };
    const erros = (crua.corpo as { errors?: unknown })?.errors;
    return falha(
      "HTTP",
      Array.isArray(erros) ? mensagemDosErros(erros as never[], `Erro HTTP ${crua.http}`) : `Erro HTTP ${crua.http}`,
      crua.corpo,
    );
  } catch (e) {
    return deErro(e);
  }
}
