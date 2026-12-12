/**
 * Senha de liberação (rotas.md §9, decisoes.md item 8). Família C.
 *
 * `validarsenha` registra a liberação e devolve `data.id_liberacao`, que as
 * rotas protegidas aceitam como campo opcional.
 */
import { z } from "zod";
import {
  booleanoFlex,
  erroFamiliaC,
  idLiberacao,
  inteiroFlex,
  simNao,
} from "./comum";

/** Operações protegidas conhecidas. O front legado só usa a 26. */
export const OPERACAO_LIBERACAO = {
  LIBERACAO_CREDITO: 26,
} as const;

export const operadorLiberador = z.object({
  n_codigooperador: z.number().int(),
  str_nome: z.string(),
  str_codigocartao: z.string().optional(), // não lido
  str_desativar_dupla_liberacao: simNao,
});
/** `data` comum a `ultimoacesso` e `pedirsenha`. */
export const dadosPedidoSenha = z.object({
  precisa_senha: z.boolean(),
  tipo_senha: z.number().int().optional(), // não lido
  mensagem: z.string(),
  observacao_senha: z.string(),
  codigo_nivel_acesso: z.number().int(),
  str_descr_nivel_acesso: z.string(),
  ativaduplliberacao: simNao.optional(),
  operadores: z.array(operadorLiberador),
});
const respostaPedidoSenha = z.object({
  success: z.literal(true),
  statuscode: z.number().int(),
  msgerro: z.string(),
  data: dadosPedidoSenha,
});
export type OperadorLiberador = z.infer<typeof operadorLiberador>;
export type DadosPedidoSenha = z.infer<typeof dadosPedidoSenha>;

// POST /operador/ultimoacesso
export const operadorUltimoAcessoRequisicao = z.object({
  codigo_terminal: inteiroFlex,
  entrada_sistema: booleanoFlex.default(false),
});
export const operadorUltimoAcessoResposta = respostaPedidoSenha;
export const operadorUltimoAcessoErro = erroFamiliaC;
export type OperadorUltimoAcessoRequisicao = z.infer<typeof operadorUltimoAcessoRequisicao>;
export type OperadorUltimoAcessoRequisicaoEntrada = z.input<typeof operadorUltimoAcessoRequisicao>;
export type OperadorUltimoAcessoResposta = z.infer<typeof operadorUltimoAcessoResposta>;
export type OperadorUltimoAcessoErro = z.infer<typeof operadorUltimoAcessoErro>;

// POST /operador/pedirsenha
export const operadorPedirSenhaRequisicao = z.object({
  codigo_operacao: inteiroFlex,
  observacao_senha: z.string().default(""),
  codigo_terminal: inteiroFlex,
  leitor_biometrico_terminal: simNao.default("N"),
});
export const operadorPedirSenhaResposta = respostaPedidoSenha;
export const operadorPedirSenhaErro = erroFamiliaC;
export type OperadorPedirSenhaRequisicao = z.infer<typeof operadorPedirSenhaRequisicao>;
export type OperadorPedirSenhaRequisicaoEntrada = z.input<typeof operadorPedirSenhaRequisicao>;
export type OperadorPedirSenhaResposta = z.infer<typeof operadorPedirSenhaResposta>;
export type OperadorPedirSenhaErro = z.infer<typeof operadorPedirSenhaErro>;

// POST /operador/validarsenha — o legado manda `codigo_terminal` 7 fixo
// (decisoes.md item 6): a API aceita qualquer inteiro e usa o da sessão.
export const operadorValidarSenhaRequisicao = z.object({
  codigo_terminal: inteiroFlex,
  codigo_operador_digitado: inteiroFlex,
  senha_digitada: z.string().min(1, "Senha não informada"),
  codigo_nivel_acesso: inteiroFlex.optional(),
  ok_leitor_biometrico: booleanoFlex.default(false),
  etapa: inteiroFlex.pipe(z.union([z.literal(1), z.literal(2)])).default(1),
  /** V2: dados para o registro da liberação (`pdv.release_authorizations`). */
  codigo_operacao: inteiroFlex.optional(),
  n_controlecaixa: inteiroFlex.optional(),
  n_codigocupom: inteiroFlex.optional(),
  /** V2: na etapa 2 da dupla liberação, o `id_liberacao` devolvido na etapa 1. */
  id_liberacao: idLiberacao.optional(),
});
export const operadorValidarSenhaResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int(),
  msgerro: z.string(),
  data: z.object({
    autorizado: z.boolean(),
    cod_operador_autorizador: z.number().int().optional(), // não lido
    nome_operador_autorizador: z.string().optional(), // não lido
    mensagem: z.string(),
    /** V2 (decisoes.md item 8): presente quando `autorizado`. */
    id_liberacao: z.string().optional(),
  }),
});
export const operadorValidarSenhaErro = erroFamiliaC;
export type OperadorValidarSenhaRequisicao = z.infer<typeof operadorValidarSenhaRequisicao>;
export type OperadorValidarSenhaRequisicaoEntrada = z.input<typeof operadorValidarSenhaRequisicao>;
export type OperadorValidarSenhaResposta = z.infer<typeof operadorValidarSenhaResposta>;
export type OperadorValidarSenhaErro = z.infer<typeof operadorValidarSenhaErro>;
