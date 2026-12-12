import type { CaixaStatusResposta } from "@easypdv/shared";
import { apiClient } from "@/shared/http/api-client";
import type { AbrirCaixaEntrada, AbrirCaixaResultado, CaixaStatus, DadosAbertura } from "./tipos";

/** Lança no erro de negócio (ex.: 404 "Terminal não encontrado"), para a tela mostrar a mensagem. */
export async function obterStatusCaixa(): Promise<CaixaStatusResposta> {
  const resposta = await apiClient.get<CaixaStatus>("/caixa/status");
  if (!resposta?.success) throw new Error(resposta?.erro ?? "Erro ao verificar o caixa.");
  return resposta;
}

export function obterDadosAbertura(): Promise<DadosAbertura> {
  return apiClient.get<DadosAbertura>("/caixa/abertura");
}

export function abrirCaixa(entrada: AbrirCaixaEntrada): Promise<AbrirCaixaResultado> {
  return apiClient.post<AbrirCaixaResultado>("/caixa/abertura", entrada);
}
