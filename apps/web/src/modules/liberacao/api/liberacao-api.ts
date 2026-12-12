import type {
  OperadorPedirSenhaErro,
  OperadorPedirSenhaRequisicaoEntrada,
  OperadorPedirSenhaResposta,
  OperadorUltimoAcessoErro,
  OperadorUltimoAcessoRequisicaoEntrada,
  OperadorUltimoAcessoResposta,
  OperadorValidarSenhaErro,
  OperadorValidarSenhaRequisicaoEntrada,
  OperadorValidarSenhaResposta,
} from "@easypdv/shared";
import { apiClient } from "@/shared/http/api-client";

export type PedidoSenhaResultado = OperadorUltimoAcessoResposta | OperadorUltimoAcessoErro | OperadorPedirSenhaResposta | OperadorPedirSenhaErro;
export type ValidarSenhaResultado = OperadorValidarSenhaResposta | OperadorValidarSenhaErro;

export const verificarUltimoAcesso = (corpo: OperadorUltimoAcessoRequisicaoEntrada) =>
  apiClient.post<OperadorUltimoAcessoResposta | OperadorUltimoAcessoErro>("/operador/ultimoacesso", corpo);

export const pedirSenha = (corpo: OperadorPedirSenhaRequisicaoEntrada) =>
  apiClient.post<OperadorPedirSenhaResposta | OperadorPedirSenhaErro>("/operador/pedirsenha", corpo);

export const validarSenha = (corpo: OperadorValidarSenhaRequisicaoEntrada) => apiClient.post<ValidarSenhaResultado>("/operador/validarsenha", corpo);
