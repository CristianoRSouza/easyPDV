import { ApiError } from "@/shared/http/api-error";
import { SESSION_BASE, apiClient, readBody, request, toResult } from "@/shared/http/api-client";
import type { LoginEntrada, LoginResposta, OperadorSessao, UsuarioResposta } from "./tipos";

/** Etapa 1 do login: identifica o operador pelo código (rota pública da API). */
export function buscarUsuario(codigo: string): Promise<UsuarioResposta> {
  return apiClient.get<UsuarioResposta>(`/auth/usuario/${encodeURIComponent(codigo.trim())}`);
}

/**
 * Login e logout NÃO disparam o aviso de sessão expirada: um 401 aqui é credencial
 * recusada, não sessão vencida.
 */
export async function entrar(entrada: LoginEntrada): Promise<LoginResposta> {
  const response = await request("/login", { method: "POST", body: entrada }, SESSION_BASE);
  if (response.status === 401) {
    const body = ((await readBody(response)) ?? {}) as { erro?: string };
    return { success: false, erro: body.erro ?? "Código ou senha inválidos." };
  }
  return toResult<LoginResposta>(response);
}

export async function sair(): Promise<void> {
  await request("/logout", { method: "POST", body: {} }, SESSION_BASE).catch(() => undefined);
}

/** `null` quando não há sessão: ausência de sessão não é erro aqui. */
export async function operadorAtual(): Promise<OperadorSessao | null> {
  const response = await request("", {}, SESSION_BASE);
  if (response.status === 401) return null;
  const body = await toResult<{ success: boolean; operador?: OperadorSessao }>(response);
  if (!body?.operador) throw new ApiError(response.status, "sessao_invalida", "Resposta de sessão inválida.");
  return body.operador;
}
