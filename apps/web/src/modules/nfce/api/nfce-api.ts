import type {
  ClienteDocumentoErro,
  ClienteDocumentoResposta,
  ClienteInfo,
  NfceCancelarErro,
  NfceCancelarRequisicaoEntrada,
  NfceCancelarResposta,
  NfceCorrigirNcmErro,
  NfceCorrigirNcmRequisicaoEntrada,
  NfceCorrigirNcmResposta,
  NfceEmitirErro,
  NfceEmitirRequisicaoEntrada,
  NfceEmitirResposta,
  NfceImprimirErro,
  NfceImprimirRequisicaoEntrada,
  NfceImprimirResposta,
  NfceValidarNcmCadastroErro,
  NfceValidarNcmCadastroResposta,
  NfceValidarNcmErro,
  NfceValidarNcmRequisicaoEntrada,
  NfceValidarNcmResposta,
  NfceVerificarErro,
  NfceVerificarRequisicaoEntrada,
  NfceVerificarResposta,
} from "@easypdv/shared";
import { apiClient } from "@/shared/http/api-client";

export type VerificarNfceResposta = NfceVerificarResposta | NfceVerificarErro;
export type ValidarNcmResposta = NfceValidarNcmResposta | NfceValidarNcmErro;
export type ValidarNcmCadastroResposta = NfceValidarNcmCadastroResposta | NfceValidarNcmCadastroErro;
export type CorrigirNcmResposta = NfceCorrigirNcmResposta | NfceCorrigirNcmErro;
export type EmitirNfceResposta = NfceEmitirResposta | NfceEmitirErro;
export type ImprimirNfceResposta = NfceImprimirResposta | NfceImprimirErro;
export type CancelarNfceResposta = NfceCancelarResposta | NfceCancelarErro;

export type DadosNfceEmitida = NfceVerificarResposta["data"];
export type PendenciasNcm = NfceValidarNcmResposta["data"];
export type NfceEmitida = NfceEmitirResposta["data"];

/** Campos do formulário de emissão (os da venda/terminal/loja o Checkout completa). */
export type DadosFormularioNfce = Omit<NfceEmitirRequisicaoEntrada, "n_controlecaixa" | "n_codigocupom" | "cod_terminal" | "codigo_loja" | "fp_cupom_especial">;

export const verificarNfce = (e: NfceVerificarRequisicaoEntrada) => apiClient.post<VerificarNfceResposta>("/nfce/verificar", e);
export const validarNcm = (e: NfceValidarNcmRequisicaoEntrada) => apiClient.post<ValidarNcmResposta>("/nfce/validar-ncm", e);
export const validarNcmCadastro = (ncm: string) => apiClient.post<ValidarNcmCadastroResposta>("/nfce/validar-ncm-cadastro", { ncm });
export const corrigirNcm = (e: NfceCorrigirNcmRequisicaoEntrada) => apiClient.post<CorrigirNcmResposta>("/nfce/corrigir-ncm", e);
/** O BFF dá 90 s de timeout para esta rota (web.md). */
export const emitirNfce = (e: NfceEmitirRequisicaoEntrada) => apiClient.post<EmitirNfceResposta>("/nfce/emitir", e);
export const imprimirNfce = (e: NfceImprimirRequisicaoEntrada) => apiClient.post<ImprimirNfceResposta>("/nfce/imprimir", e);
export const cancelarNfce = (e: NfceCancelarRequisicaoEntrada) => apiClient.post<CancelarNfceResposta>("/nfce/cancelar", e);

export type ClienteDocumento = ClienteInfo;

/**
 * `GET /cliente/documento?doc=&tipo=` — preenche nome/endereço na emissão. Não encontrado
 * (`data: {}`) ou erro → null.
 */
export async function buscarClientePorDocumento(doc: string, tipo: "CPF" | "CNPJ"): Promise<ClienteInfo | null> {
  const q = new URLSearchParams({ doc, tipo });
  const r = await apiClient.get<ClienteDocumentoResposta | ClienteDocumentoErro>(`/cliente/documento?${q.toString()}`);
  if (r?.success && r.data && "codigo_cliente" in r.data) return r.data as ClienteInfo;
  return null;
}
