/**
 * Catálogo e cadastros auxiliares (rotas.md §4): produtos, comandas, formas de
 * pagamento e preferências, formas fiscais da NFC-e, bancos, contas da
 * empresa, adquirentes, operadoras (bandeiras), planos, UF, cidade e motoboys.
 */
import { z } from "zod";
import {
  erroFamiliaA,
  erroFamiliaB,
  erroFamiliaC,
  inteiroFlex,
  simNao,
  textoFlex,
} from "./comum";

/** Códigos virtuais de forma de pagamento (rotas.md §4.3, decisoes.md item 11). */
export const FORMA_PAGTO = {
  DINHEIRO: 1,
  CHEQUE: 2,
  CHEQUE_TERCEIRO: 3,
  CUPOM_ESPECIAL: 7,
  DELIVERY: 103,
  PIX: 104,
  /** Como a API devolve. O front legado converte -1→601 e -2→602. */
  CARTAO_POS_API: -1,
  CARTAO_TEF_API: -2,
  CARTAO_POS_FRONT: 601,
  CARTAO_TEF_FRONT: 602,
} as const;

/** Descrições comparadas ao pé da letra pelo Checkout (decisoes.md item 5). */
export const DESCRICAO_FORMA = { DINHEIRO: "DINHEIRO", PIX: "PIX" } as const;

// GET /produtos/pdv — família D (array cru).
export const produtoPdv = z.object({
  codigoProduto: z.number().int(),
  codigoBarras: z.string(),
  descricao: z.string(),
  precoVenda: z.number(),
  unidade: z.string(),
  foto: z.string(), // base64 JPEG ou "" (desde a migração 0005 sempre "": public só tem URL)
  /** V2: URL da foto (public.products.image_url). Campo novo e opcional; o front legado ignora. */
  fotoUrl: z.string().optional(),
});
export const produtosPdvResposta = z.array(produtoPdv);
/** HTTP 500 `{ success:false, error }` — aqui é `error`, não `erro`. */
export const produtosPdvErro = z.object({
  success: z.literal(false),
  error: z.string(),
});
export type ProdutoPdv = z.infer<typeof produtoPdv>;
export type ProdutosPdvResposta = z.infer<typeof produtosPdvResposta>;
export type ProdutosPdvErro = z.infer<typeof produtosPdvErro>;

// GET /comandas/pdv — família D.
export const comandaPdv = z.object({
  id: z.string(),
  numeroComanda: z.string(),
  numeroMesa: z.string(),
  nomeCliente: z.string(),
  tempoAberto: z.number(), // minutos
  valorTotal: z.number(),
});
export const comandasPdvResposta = z.array(comandaPdv);
/** HTTP 500 com `[]`. */
export const comandasPdvErro = z.array(z.unknown()).length(0);
export type ComandaPdv = z.infer<typeof comandaPdv>;
export type ComandasPdvResposta = z.infer<typeof comandasPdvResposta>;

// POST /formapagto/pdv — família D. O front manda sempre zero; o servidor
// resolve terminal e operador pela sessão.
export const formasPagamentoPdvRequisicao = z.object({
  codigoTerminal: inteiroFlex.default(0),
  codigoOperador: inteiroFlex.default(0),
});
export const formaPagamentoPdv = z.object({
  codigoFormaPagto: z.number().int(), // -1 POS, -2 TEF
  descricao: z.string(),
  permitir_troco: simNao,
  ativa_cliente_venda: simNao,
  favorito: simNao,
  escondido: simNao,
  ordem: z.number().int(),
});
export const formasPagamentoPdvResposta = z.array(formaPagamentoPdv);
/** Objeto com `erro` ou `error` → o front mostra lista vazia. */
export const formasPagamentoPdvErro = z.object({
  success: z.literal(false).optional(),
  erro: z.string().optional(),
  error: z.string().optional(),
});
export type FormasPagamentoPdvRequisicao = z.infer<typeof formasPagamentoPdvRequisicao>;
export type FormasPagamentoPdvRequisicaoEntrada = z.input<typeof formasPagamentoPdvRequisicao>;
export type FormaPagamentoPdv = z.infer<typeof formaPagamentoPdv>;
export type FormasPagamentoPdvResposta = z.infer<typeof formasPagamentoPdvResposta>;
export type FormasPagamentoPdvErro = z.infer<typeof formasPagamentoPdvErro>;

// POST /preferencias/formapagto — família C (só `success` e `msgerro`).
// Aceita 601/602 e -1/-2 (decisoes.md item 11).
export const preferenciasFormaPagtoRequisicao = z
  .object({
    codigoFormaPagto: inteiroFlex,
    codigoTerminal: inteiroFlex.default(0),
    codigoOperador: inteiroFlex.default(0),
    favorito: simNao,
    escondido: simNao,
    ordem: inteiroFlex,
  })
  .refine((p) => !(p.favorito === "S" && p.escondido === "S"), {
    message: "Favorito e escondido são mutuamente exclusivos",
    path: ["escondido"],
  });
export const preferenciasFormaPagtoResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int().optional(),
  msgerro: z.string().optional(),
});
export const preferenciasFormaPagtoErro = z.object({
  success: z.literal(false),
  statuscode: z.number().int().optional(),
  msgerro: z.string(),
});
export type PreferenciasFormaPagtoRequisicao = z.infer<typeof preferenciasFormaPagtoRequisicao>;
export type PreferenciasFormaPagtoRequisicaoEntrada = z.input<typeof preferenciasFormaPagtoRequisicao>;
export type PreferenciasFormaPagtoResposta = z.infer<typeof preferenciasFormaPagtoResposta>;
export type PreferenciasFormaPagtoErro = z.infer<typeof preferenciasFormaPagtoErro>;

// POST /preferencias/formapagto/restaurar-padrao — família C.
export const preferenciasRestaurarPadraoRequisicao = z.object({
  codigoTerminal: inteiroFlex.default(0),
  codigoOperador: inteiroFlex.default(0),
});
export const preferenciasRestaurarPadraoResposta = preferenciasFormaPagtoResposta;
export const preferenciasRestaurarPadraoErro = preferenciasFormaPagtoErro;
export type PreferenciasRestaurarPadraoRequisicao = z.infer<typeof preferenciasRestaurarPadraoRequisicao>;
export type PreferenciasRestaurarPadraoRequisicaoEntrada = z.input<typeof preferenciasRestaurarPadraoRequisicao>;
export type PreferenciasRestaurarPadraoResposta = z.infer<typeof preferenciasRestaurarPadraoResposta>;
export type PreferenciasRestaurarPadraoErro = z.infer<typeof preferenciasRestaurarPadraoErro>;

// GET /nfce/formapagto — família C. Meios de pagamento fiscais (tPag) usados
// pelo cupom especial (forma 7).
export const nfceFormaPagamento = z.object({
  str_codigo_formapgto: z.string(), // string numérica ("01")
  str_formapgto: z.string(),
});
export const nfceFormasPagamentoResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int().optional(),
  msgerro: z.string().optional(),
  data: z.array(nfceFormaPagamento),
});
export const nfceFormasPagamentoErro = z.object({
  success: z.literal(false),
  statuscode: z.number().int().optional(),
  msgerro: z.string().optional(),
  erro: z.string().optional(),
});
export type NfceFormaPagamento = z.infer<typeof nfceFormaPagamento>;
export type NfceFormasPagamentoResposta = z.infer<typeof nfceFormasPagamentoResposta>;
export type NfceFormasPagamentoErro = z.infer<typeof nfceFormasPagamentoErro>;

// GET /bancos — família D.
export const banco = z.object({
  str_codigobanco: z.string(), // FEBRABAN, ex. "001"
  str_nomebanco: z.string(),
});
export const bancosResposta = z.array(banco);
export type Banco = z.infer<typeof banco>;
export type BancosResposta = z.infer<typeof bancosResposta>;

// GET /contas_bancarias — família B. Contas da EMPRESA (destino do recebimento).
export const contaBancariaEmpresa = z.object({
  codigo_contabanco: z.number().int(),
  descricao_completa: z.string(),
});
export const contasBancariasResposta = z.object({
  success: z.literal(true),
  statusCode: z.number().int().optional(),
  msgErro: z.string().optional(),
  data: z.object({
    total: z.number().int(),
    contas_bancarias: z.array(contaBancariaEmpresa),
  }),
});
export const contasBancariasErro = erroFamiliaB;
export type ContaBancariaEmpresa = z.infer<typeof contaBancariaEmpresa>;
export type ContasBancariasResposta = z.infer<typeof contasBancariasResposta>;
export type ContasBancariasErro = z.infer<typeof contasBancariasErro>;

// GET /adquirentecartao — família D.
export const adquirenteCartao = z.object({
  str_id: z.string(),
  str_adquirente: z.string(),
  str_padrao: simNao,
});
export const adquirentesCartaoResposta = z.array(adquirenteCartao);
export type AdquirenteCartao = z.infer<typeof adquirenteCartao>;
export type AdquirentesCartaoResposta = z.infer<typeof adquirentesCartaoResposta>;

// GET /operadoracartao?str_id= — família D (bandeiras). Código é STRING.
export const operadorasCartaoRequisicao = z.object({
  str_id: textoFlex.pipe(z.string().trim().min(1, "Adquirente não informado")),
});
export const operadoraCartao = z.object({
  n_codigoopcartao: z.string(),
  str_descricao: z.string(),
});
export const operadorasCartaoResposta = z.array(operadoraCartao);
export type OperadorasCartaoRequisicao = z.infer<typeof operadorasCartaoRequisicao>;
export type OperadorasCartaoRequisicaoEntrada = z.input<typeof operadorasCartaoRequisicao>;
export type OperadoraCartao = z.infer<typeof operadoraCartao>;
export type OperadorasCartaoResposta = z.infer<typeof operadorasCartaoResposta>;

// GET /planocartao?n_codigoopcartao=&str_id= — família D. TUDO string.
export const planosCartaoRequisicao = z.object({
  n_codigoopcartao: textoFlex.pipe(z.string().trim().min(1, "Bandeira não informada")),
  str_id: textoFlex.pipe(z.string().trim().min(1, "Adquirente não informado")),
});
export const planoCartao = z.object({
  /** "1" débito, "2" crédito à vista, "3" parcelado loja, "4" parcelado ADM. */
  n_codigodcp: z.string(),
  str_descricaodcp: z.string(),
  n_parcela: z.string(),
  n_tarifa: z.string(),
  n_tipo_calculo_d_pgto: z.string(),
  n_dias_pagto: z.string(),
  n_codigocontabanco: z.string(),
});
export const planosCartaoResposta = z.array(planoCartao);
export type PlanosCartaoRequisicao = z.infer<typeof planosCartaoRequisicao>;
export type PlanosCartaoRequisicaoEntrada = z.input<typeof planosCartaoRequisicao>;
export type PlanoCartao = z.infer<typeof planoCartao>;
export type PlanosCartaoResposta = z.infer<typeof planosCartaoResposta>;

// GET /cbs/uf — família C.
export const uf = z.object({
  codigo: z.number().int(), // IBGE
  sigla: z.string(),
  nome: z.string(),
});
export const cbsUfResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int(),
  msgerro: z.string(),
  data: z.array(uf),
});
export const cbsUfErro = erroFamiliaC;
export type Uf = z.infer<typeof uf>;
export type CbsUfResposta = z.infer<typeof cbsUfResposta>;
export type CbsUfErro = z.infer<typeof cbsUfErro>;

// GET /cidade?uf= — família C.
export const cidadeRequisicao = z.object({
  uf: z
    .string()
    .trim()
    .length(2, "UF deve ter 2 letras")
    .transform((s) => s.toUpperCase()),
});
export const cidade = z.object({
  str_codigocidade: z.string(), // IBGE 7 dígitos
  str_estado: z.string(),
  str_cidade: z.string(), // comparado byte a byte com /loja/pdv e /cliente/documento
  str_cep: z.string(),
});
export const cidadeResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int(),
  msgerro: z.string(),
  data: z.array(cidade),
});
export const cidadeErro = erroFamiliaC;
export type CidadeRequisicao = z.infer<typeof cidadeRequisicao>;
export type CidadeRequisicaoEntrada = z.input<typeof cidadeRequisicao>;
export type Cidade = z.infer<typeof cidade>;
export type CidadeResposta = z.infer<typeof cidadeResposta>;
export type CidadeErro = z.infer<typeof cidadeErro>;

// GET /motoboy/lista — família A.
export const motoboy = z.object({
  codigoFuncionario: z.number().int(),
  nomeCompleto: z.string(),
});
export const motoboyListaResposta = z.object({
  success: z.literal(true),
  motoboys: z.array(motoboy),
});
export const motoboyListaErro = erroFamiliaA.partial({ erro: true });
export type Motoboy = z.infer<typeof motoboy>;
export type MotoboyListaResposta = z.infer<typeof motoboyListaResposta>;
export type MotoboyListaErro = z.infer<typeof motoboyListaErro>;
