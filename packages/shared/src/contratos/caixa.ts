/**
 * Caixa (rotas.md §3.2–3.4). Família A.
 * O terminal não vem na requisição: sai do token (decisoes.md item 10).
 */
import { z } from "zod";
import { erroFamiliaA, inteiroFlex, numeroFlex } from "./comum";

export const terminalResumo = z.object({
  codigo: z.number().int(),
  nome: z.string(),
});
export type TerminalResumo = z.infer<typeof terminalResumo>;

// GET /caixa/status — o caixa só conta como aberto se foi aberto HOJE.
export const caixaStatusResposta = z.discriminatedUnion("aberto", [
  z.object({
    success: z.literal(true),
    aberto: z.literal(true),
    n_controlecaixa: z.number().int(),
  }),
  z.object({
    success: z.literal(true),
    aberto: z.literal(false),
  }),
]);
/** 404 "Terminal não encontrado: X" / 500 — sempre com `aberto:false`. */
export const caixaStatusErro = erroFamiliaA.extend({ aberto: z.literal(false) });
export type CaixaStatusResposta = z.infer<typeof caixaStatusResposta>;
export type CaixaStatusErro = z.infer<typeof caixaStatusErro>;

// GET /caixa/abertura — dados para o diálogo de abertura.
export const caixaAberturaDadosResposta = z.object({
  success: z.literal(true),
  terminal: terminalResumo,
  dataHoraServidor: z.string(),
  proximoControleCaixa: z.number().int(),
  saldoAnterior: z.number(),
});
export const caixaAberturaDadosErro = erroFamiliaA;
export type CaixaAberturaDadosResposta = z.infer<typeof caixaAberturaDadosResposta>;
export type CaixaAberturaDadosErro = z.infer<typeof caixaAberturaDadosErro>;

// POST /caixa/abertura — abre o caixa do terminal.
export const caixaAbrirRequisicao = z.object({
  codigoOperador: inteiroFlex,
  /** Reais (o front digita em centavos e divide por 100). Máx. 999.999,99. */
  suprimentoInicial: numeroFlex.pipe(z.number().min(0).max(999_999.99)),
});
export const caixaAbrirResposta = z.object({
  success: z.literal(true),
  caixa: z.object({
    n_controlecaixa: z.number().int(),
    terminal: terminalResumo,
    dataAbertura: z.string(),
    horaAbertura: z.string().optional(),
  }),
});
/** 409 quando já existe caixa aberto hoje no terminal. */
export const caixaAbrirErro = erroFamiliaA;
export type CaixaAbrirRequisicao = z.infer<typeof caixaAbrirRequisicao>;
export type CaixaAbrirRequisicaoEntrada = z.input<typeof caixaAbrirRequisicao>;
export type CaixaAbrirResposta = z.infer<typeof caixaAbrirResposta>;
export type CaixaAbrirErro = z.infer<typeof caixaAbrirErro>;
