import { apiClient } from "@/shared/http/api-client";
import { normalizarCodigoForma } from "../lib/formas";
import type {
  AdicionarPagamentoEntrada,
  AdicionarPagamentoResposta,
  ConsultarPrazoEntrada,
  ConsultarPrazoResposta,
  EditarPagamentoEntrada,
  EditarPagamentoResposta,
  ExcluirPagamentoEntrada,
  ExcluirPagamentoResposta,
  FormaPagamento,
  FormasPagamentoResposta,
  ListarPagamentosResposta,
  PagamentoLancado,
  PreferenciaResposta,
} from "./tipos";

/** `POST /formapagto/pdv`: erro (objeto) vira lista vazia, como no legado. */
export async function listarFormasPagamento(): Promise<FormaPagamento[]> {
  const resposta = await apiClient.post<FormasPagamentoResposta>("/formapagto/pdv", { codigoTerminal: 0, codigoOperador: 0 });
  if (!Array.isArray(resposta)) return [];
  return resposta.map((f) => ({ ...f, codigoFormaPagto: normalizarCodigoForma(f.codigoFormaPagto) }));
}

/** `GET /venda/formapagto`: cada elemento é uma parcela. `statuscode 400` é silencioso (lista vazia). */
export async function listarPagamentos(nControleCaixa: number, nCodigoCupom: number): Promise<PagamentoLancado[]> {
  const q = new URLSearchParams({ n_controlecaixa: String(nControleCaixa), n_codigocupom: String(nCodigoCupom) });
  const resposta = await apiClient.get<ListarPagamentosResposta>(`/venda/formapagto?${q.toString()}`);
  if (resposta?.success) return resposta.data ?? [];
  if (resposta && resposta.statuscode === 400) return [];
  throw new Error(resposta?.msgerro || "Erro ao consultar os pagamentos da venda.");
}

export function adicionarPagamento(entrada: AdicionarPagamentoEntrada): Promise<AdicionarPagamentoResposta> {
  return apiClient.post<AdicionarPagamentoResposta>("/venda/formapagto/add", entrada);
}

export function excluirPagamento(entrada: ExcluirPagamentoEntrada): Promise<ExcluirPagamentoResposta> {
  return apiClient.post<ExcluirPagamentoResposta>("/venda/formapagto/delete", entrada);
}

export function editarPagamento(entrada: EditarPagamentoEntrada): Promise<EditarPagamentoResposta> {
  return apiClient.post<EditarPagamentoResposta>("/venda/formapagto/edit", entrada);
}

export function consultarPrazo(entrada: ConsultarPrazoEntrada): Promise<ConsultarPrazoResposta> {
  return apiClient.post<ConsultarPrazoResposta>("/venda/formapagto/prazo", entrada);
}

export function salvarPreferenciaForma(entrada: {
  codigoFormaPagto: number;
  favorito: "S" | "N";
  escondido: "S" | "N";
  ordem: number;
}): Promise<PreferenciaResposta> {
  return apiClient.post<PreferenciaResposta>("/preferencias/formapagto", { ...entrada, codigoTerminal: 0, codigoOperador: 0 });
}

export function restaurarPreferenciasFormas(): Promise<PreferenciaResposta> {
  return apiClient.post<PreferenciaResposta>("/preferencias/formapagto/restaurar-padrao", { codigoTerminal: 0, codigoOperador: 0 });
}
