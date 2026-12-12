import type { AuthUsuarioErro, AuthUsuarioResposta } from "@easypdv/shared";

/** `GET /auth/usuario/:codigo` (rotas.md §2.1, família A). */
export type UsuarioResposta = AuthUsuarioResposta | AuthUsuarioErro;

/**
 * Contrato do BFF (`/api/session*`), não da API: dados não secretos do operador logado.
 * O token nunca chega ao navegador.
 */
export interface OperadorSessao {
  codigoOperador: number;
  nomeOperador: string;
  codigoTerminal: number | null;
  codigoLoja: number | null;
}

export interface LoginEntrada {
  codigoOperador: number;
  senha: string;
  codigoTerminal: number;
}

/** `POST /api/session/login`: sucesso traz o operador; recusa traz `erro` (sem token, nunca). */
export type LoginResposta = { success: true; operador: OperadorSessao } | { success: false; erro: string };
