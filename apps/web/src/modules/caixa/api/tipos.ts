import type {
  CaixaAberturaDadosErro,
  CaixaAberturaDadosResposta,
  CaixaAbrirErro,
  CaixaAbrirRequisicaoEntrada,
  CaixaAbrirResposta,
  CaixaStatusErro,
  CaixaStatusResposta,
} from "@easypdv/shared";

/** `GET /caixa/status` (rotas.md §3.2). */
export type CaixaStatus = CaixaStatusResposta | CaixaStatusErro;

/** `GET /caixa/abertura` (rotas.md §3.3). */
export type DadosAbertura = CaixaAberturaDadosResposta | CaixaAberturaDadosErro;

/** `POST /caixa/abertura` (rotas.md §3.4). `suprimentoInicial` em reais. */
export type AbrirCaixaEntrada = CaixaAbrirRequisicaoEntrada;
export type AbrirCaixaResultado = CaixaAbrirResposta | CaixaAbrirErro;
