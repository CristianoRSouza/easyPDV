import type {
  Banco,
  BancosResposta,
  ClienteContaBancariaDeleteErro,
  ClienteContaBancariaDeleteResposta,
  ClienteContasBancariasResposta,
  ContaBancariaCliente,
  ContaBancariaEmpresa,
  ContasBancariasErro,
  ContasBancariasResposta,
  VendaFormaPagtoCreditoVerificarErro,
  VendaFormaPagtoCreditoVerificarRequisicaoEntrada,
  VendaFormaPagtoCreditoVerificarResposta,
} from "@easypdv/shared";
import { apiClient } from "@/shared/http/api-client";

export type { Banco, ContaBancariaCliente, ContaBancariaEmpresa };
export type VerificarCreditoEntrada = VendaFormaPagtoCreditoVerificarRequisicaoEntrada;
export type VerificarCreditoResposta = VendaFormaPagtoCreditoVerificarResposta | VendaFormaPagtoCreditoVerificarErro;
export type ExcluirContaClienteResposta = ClienteContaBancariaDeleteResposta | ClienteContaBancariaDeleteErro;

/** `GET /contas_bancarias` — contas da EMPRESA (destino do recebimento; obrigatória na forma 4). */
export async function listarContasEmpresa(): Promise<ContaBancariaEmpresa[]> {
  const r = await apiClient.get<ContasBancariasResposta | ContasBancariasErro>("/contas_bancarias");
  return r?.success ? r.data.contas_bancarias : [];
}

/** `GET /bancos` (família D). */
export async function listarBancos(): Promise<Banco[]> {
  const r = await apiClient.get<BancosResposta | unknown>("/bancos");
  return Array.isArray(r) ? (r as Banco[]) : [];
}

/** `GET /cliente/contasbancarias?codigo_cliente=` — contas de cheque do cliente. Sem contas → []. */
export async function listarContasCliente(codigoCliente: string): Promise<ContaBancariaCliente[]> {
  const r = await apiClient.get<ClienteContasBancariasResposta | unknown>(
    `/cliente/contasbancarias?codigo_cliente=${encodeURIComponent(codigoCliente)}`,
  );
  return Array.isArray(r) ? (r as ContaBancariaCliente[]) : [];
}

/** `POST /cliente/contabancaria/delete` — chave em MAIÚSCULAS, como o legado. */
export function excluirContaCliente(strCodigoConta: string): Promise<ExcluirContaClienteResposta> {
  return apiClient.post<ExcluirContaClienteResposta>("/cliente/contabancaria/delete", { STR_CODIGOCONTA: strCodigoConta });
}

/** `POST /venda/formapagto/credito/verificar`. */
export function verificarCredito(entrada: VerificarCreditoEntrada): Promise<VerificarCreditoResposta> {
  return apiClient.post<VerificarCreditoResposta>("/venda/formapagto/credito/verificar", entrada);
}
