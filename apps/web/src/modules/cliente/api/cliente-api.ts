import type {
  ClienteConsultarErro,
  ClienteConsultarResposta,
  VendaClienteAtualizarErro,
  VendaClienteAtualizarRequisicaoEntrada,
  VendaClienteAtualizarResposta,
} from "@easypdv/shared";
import { apiClient } from "@/shared/http/api-client";

export type ConsultaClientesResultado = ClienteConsultarResposta | ClienteConsultarErro;
export type AtualizarClienteResultado = VendaClienteAtualizarResposta | VendaClienteAtualizarErro;

export const consultarClientes = (corpo: Record<string, string>) => apiClient.post<ConsultaClientesResultado>("/cliente/consultar", corpo);

/** Troca o cliente da venda; a API recusa (409) se já houver pagamento. */
export const atualizarClienteVenda = (corpo: VendaClienteAtualizarRequisicaoEntrada) =>
  apiClient.post<AtualizarClienteResultado>("/venda/cliente/atualizar", corpo);
