/**
 * Autenticação (rotas.md §2). Família A.
 *
 * decisoes.md item 2: senha errada no login devolve HTTP 200 com
 * `{ success:false, erro }` (um 401 derrubaria a tela do legado).
 * decisoes.md item 10: o login recebe o código do terminal (opcional; sem ele
 * vale o `DEFAULT_TERMINAL_ID` da API).
 */
import { z } from "zod";
import { erroFamiliaA, inteiroFlex } from "./comum";

// GET /auth/usuario/:codigo — público.
export const authUsuarioParams = z.object({
  codigo: z.string().trim().min(1, "Código do usuário não informado"),
});
export const authUsuarioResposta = z.object({
  success: z.literal(true),
  codigoOperador: z.number().int(),
  nomeOperador: z.string(),
  foto: z.string(), // base64 ou ""
});
/** 400 / 403 "Usuário inativo" / 404 "Usuário não encontrado" / 500. */
export const authUsuarioErro = erroFamiliaA;
export type AuthUsuarioParams = z.infer<typeof authUsuarioParams>;
export type AuthUsuarioResposta = z.infer<typeof authUsuarioResposta>;
export type AuthUsuarioErro = z.infer<typeof authUsuarioErro>;

// POST /auth/login — público.
export const authLoginRequisicao = z.object({
  codigoOperador: inteiroFlex,
  senha: z.string().min(1, "Senha não informada"),
  /** V2 (decisoes.md item 10): terminal configurado na máquina. */
  codigo_terminal: inteiroFlex.optional(),
});
export const authLoginResposta = z.object({
  success: z.literal(true),
  token: z.string().min(1),
  codigoOperador: z.number().int(),
  nomeOperador: z.string(),
});
export const authLoginErro = erroFamiliaA;
export type AuthLoginRequisicao = z.infer<typeof authLoginRequisicao>;
export type AuthLoginRequisicaoEntrada = z.input<typeof authLoginRequisicao>;
export type AuthLoginResposta = z.infer<typeof authLoginResposta>;
export type AuthLoginErro = z.infer<typeof authLoginErro>;
