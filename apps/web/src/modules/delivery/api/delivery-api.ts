import type {
  ClienteTelefone,
  ClienteTelefoneErro,
  ClienteTelefoneResposta,
  MotoboyListaErro,
  MotoboyListaResposta,
} from "@easypdv/shared";
import { apiClient } from "@/shared/http/api-client";

export type { ClienteTelefone };

export interface MotoboyOpcao {
  codigo: string;
  nome: string;
}

/** `GET /motoboy/lista` (família A). Erro → lista vazia. */
export async function listarMotoboys(): Promise<MotoboyOpcao[]> {
  const r = await apiClient.get<MotoboyListaResposta | MotoboyListaErro>("/motoboy/lista");
  if (!r?.success) return [];
  return r.motoboys.map((m) => ({ codigo: String(m.codigoFuncionario), nome: m.nomeCompleto }));
}

/** `GET /cliente/telefone?telefone=` — `success:false` = nenhum cliente (lista vazia), como no legado. */
export async function buscarClientesPorTelefone(telefone: string): Promise<ClienteTelefone[]> {
  const digitos = telefone.replace(/\D/g, "");
  const r = await apiClient.get<ClienteTelefoneResposta | ClienteTelefoneErro>(`/cliente/telefone?telefone=${digitos}`);
  return r?.success ? r.clientes : [];
}
