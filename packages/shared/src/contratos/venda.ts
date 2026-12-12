/**
 * Venda (cupom) e itens (rotas.md §6) + `POST /venda/finalizar`
 * (decisoes.md item 1).
 *
 * Chave natural da venda: (`n_controlecaixa`, `n_codigocupom`).
 */
import { z } from "zod";
import {
  codigoPositivo,
  erroFamiliaA,
  erroFamiliaB,
  erroFamiliaC,
  erroFamiliaCLinha,
  idLiberacao,
  inteiroFlex,
  itemVenda,
  numeroFlex,
  simNao,
  totaisVenda,
  valoresItemVenda,
} from "./comum";

// POST /venda/nova — família A, HTTP 201.
export const vendaNovaRequisicao = z.object({
  n_controlecaixa: codigoPositivo,
  /** O Delphi ignora e usa o operador do caixa. */
  n_codigooperador: inteiroFlex.optional(),
});
export const vendaNovaResposta = z.object({
  success: z.literal(true),
  n_codigocupom: z.number().int(),
  str_codigocupom: z.string().optional(), // "000001", não lido
  n_controlecaixa: z.number().int(),
  d_data: z.string(), // "yyyy-mm-ddThh:nn:ss"
  cliente: z.object({
    codigo: z.string(), // "9-9999"
    nome: z.string(), // "CONSUMIDOR"
    documento: z.string().optional(),
    preferencia: z.string().optional(),
  }),
  vendedor: z.object({
    codigo: z.number().int(),
    nome: z.string(),
  }),
});
/** 400 caixa fechado / 404 terminal / 409 já há venda aberta / 500. */
export const vendaNovaErro = erroFamiliaA;
export type VendaNovaRequisicao = z.infer<typeof vendaNovaRequisicao>;
export type VendaNovaRequisicaoEntrada = z.input<typeof vendaNovaRequisicao>;
export type VendaNovaResposta = z.infer<typeof vendaNovaResposta>;
export type VendaNovaErro = z.infer<typeof vendaNovaErro>;

// POST /venda/aberta — família C por fora e E (PascalCase) em `venda`.
// decisoes.md item 3: sempre devolve `venda`; sem venda → `Success:false` e
// `Header.N_CodigoCupom: 0`.
export const vendaAbertaRequisicao = z.object({
  N_ControleCaixa: codigoPositivo,
});
export const itemVendaAberta = z.object({
  n_itemproduto: z.number().int(),
  n_codigoproduto: z.number().int(),
  str_codigoproduto: z.string(),
  str_descricao: z.string(),
  str_estornado: simNao,
  foto_base64: z.string().optional(),
  valores: valoresItemVenda,
});
const vendaAbertaEncontrada = z.object({
  Success: z.literal(true),
  StatusCode: z.number().int(),
  MsgErro: z.string().optional(),
  Header: z.object({
    N_CodigoCupom: z.number().int().positive(),
    N_ControleCaixa: z.number().int(),
    D_Data: z.string(),
    N_CodigoOperador: z.number().int(),
    N_CodigoVendedor: z.number().int(),
    NomeVendedor: z.string(),
    STR_CodigoCliente: z.string(),
    STR_Cliente: z.string(),
    // Lidos pelo front, não tipados no delphiApi:
    STR_DoctoCliente: z.string().optional(),
    STR_PreferenciaCliente: z.string().optional(),
  }),
  Itens: z.array(itemVendaAberta),
});
const vendaAbertaAusente = z.object({
  Success: z.literal(false),
  StatusCode: z.number().int(),
  MsgErro: z.string().optional(),
  Header: z.object({ N_CodigoCupom: z.literal(0) }),
  Itens: z.array(itemVendaAberta).max(0),
});
export const vendaAbertaResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int(),
  msgerro: z.string().optional(),
  venda: z.discriminatedUnion("Success", [vendaAbertaEncontrada, vendaAbertaAusente]),
  totais: totaisVenda.nullable(),
});
/** Só para erro de validação/servidor; "sem venda" é sucesso (ver acima). */
export const vendaAbertaErro = erroFamiliaC;
export type ItemVendaAberta = z.infer<typeof itemVendaAberta>;
export type VendaAbertaRequisicao = z.infer<typeof vendaAbertaRequisicao>;
export type VendaAbertaRequisicaoEntrada = z.input<typeof vendaAbertaRequisicao>;
export type VendaAbertaResposta = z.infer<typeof vendaAbertaResposta>;
export type VendaAbertaErro = z.infer<typeof vendaAbertaErro>;

// POST /venda/item/add — família B'. Preço não é enviado: o servidor define.
export const vendaItemAddRequisicao = z.object({
  n_controlecaixa: codigoPositivo,
  n_codigocupom: codigoPositivo,
  n_codigoproduto: codigoPositivo,
  quantidade: numeroFlex.pipe(z.number().positive()).default(1),
});
export const vendaItemAddResposta = z.object({
  success: z.literal(true),
  statusCode: z.number().int(),
  msgErro: z.string(),
  item: itemVenda,
  totais: totaisVenda,
});
export const vendaItemAddErro = erroFamiliaB;
export type VendaItemAddRequisicao = z.infer<typeof vendaItemAddRequisicao>;
export type VendaItemAddRequisicaoEntrada = z.input<typeof vendaItemAddRequisicao>;
export type VendaItemAddResposta = z.infer<typeof vendaItemAddResposta>;
export type VendaItemAddErro = z.infer<typeof vendaItemAddErro>;

// PUT /venda/item — família B'. Alterar quantidade (nova quantidade TOTAL,
// estorno "N") ou estornar (quantidade 0, estorno "S"). `preco: 0` = manter.
export const vendaItemAtualizarRequisicao = z
  .object({
    n_controlecaixa: codigoPositivo,
    n_codigocupom: codigoPositivo,
    n_itemproduto: codigoPositivo,
    n_codigoproduto: codigoPositivo,
    quantidade: numeroFlex.pipe(z.number().min(0)),
    preco: numeroFlex.pipe(z.number().min(0)).default(0),
    estorno: simNao.default("N"),
    /** V2 (decisoes.md item 8): liberação para estorno de item. */
    id_liberacao: idLiberacao.optional(),
  })
  .refine((r) => r.estorno === "S" || r.quantidade > 0, {
    message: "Quantidade deve ser maior que zero",
    path: ["quantidade"],
  });
/** No estorno o front só exige `success` (o item pode não vir). */
export const vendaItemAtualizarResposta = z.object({
  success: z.literal(true),
  statusCode: z.number().int(),
  msgErro: z.string(),
  item: itemVenda.optional(),
  totais: totaisVenda.optional(),
});
export const vendaItemAtualizarErro = erroFamiliaB;
export type VendaItemAtualizarRequisicao = z.infer<typeof vendaItemAtualizarRequisicao>;
export type VendaItemAtualizarRequisicaoEntrada = z.input<typeof vendaItemAtualizarRequisicao>;
export type VendaItemAtualizarResposta = z.infer<typeof vendaItemAtualizarResposta>;
export type VendaItemAtualizarErro = z.infer<typeof vendaItemAtualizarErro>;

// PUT /venda/desconto — família C'. Valor sempre positivo; o sinal vem de
// `tipo_operacao`. "Remover desconto" = DESCONTO, R$, 0.
export const vendaDescontoRequisicao = z.object({
  n_controlecaixa: codigoPositivo,
  n_codigocupom: codigoPositivo,
  tipo_operacao: z.enum(["DESCONTO", "ACRESCIMO"]),
  tipo_desconto: z.enum(["%", "R$"]),
  n_desc_acre_porc_geral: numeroFlex.pipe(z.number().min(0)).default(0),
  n_desc_acre_dinh_geral: numeroFlex.pipe(z.number().min(0)).default(0),
  /** V2 (decisoes.md item 8): liberação para desconto acima do teto. */
  id_liberacao: idLiberacao.optional(),
});
export const vendaDescontoResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int(),
  erro: z.string().optional(),
  desconto_aplicado: z
    .object({
      n_controlecaixa: z.number().int(),
      n_codigocupom: z.number().int(),
      n_desc_acre_porc_geral: z.number(),
      n_desc_acre_dinh_geral: z.number(),
    })
    .optional(),
  totais: totaisVenda.optional(), // ignorado pelo front
  /** Obrigatório: é o bloco que o front aplica. */
  totais_recalculados: totaisVenda,
  itens: z.array(itemVenda.extend({ success: z.boolean() })).optional(),
});
export const vendaDescontoErro = erroFamiliaCLinha;
export type VendaDescontoRequisicao = z.infer<typeof vendaDescontoRequisicao>;
export type VendaDescontoRequisicaoEntrada = z.input<typeof vendaDescontoRequisicao>;
export type VendaDescontoResposta = z.infer<typeof vendaDescontoResposta>;
export type VendaDescontoErro = z.infer<typeof vendaDescontoErro>;

// POST /venda/estornar — família B' (cancelar a venda).
export const vendaEstornarRequisicao = z.object({
  n_controlecaixa: codigoPositivo,
  n_codigocupom: codigoPositivo,
  n_codigooperador: inteiroFlex,
  /** O legado manda o próprio operador. */
  n_codigooperador_liberacao: inteiroFlex,
  motivo_cancelamento: z
    .string()
    .trim()
    .min(15, "Motivo deve ter ao menos 15 caracteres")
    .max(300, "Motivo deve ter no máximo 300 caracteres"),
  /** V2 (decisoes.md item 8). */
  id_liberacao: idLiberacao.optional(),
});
export const vendaEstornarResposta = z.object({
  success: z.literal(true),
  statusCode: z.number().int(),
  msgErro: z.string(),
  n_controlecaixa: z.number().int(),
  n_codigocupom: z.number().int(),
  operacao: z.string(),
  n_codigooperador: z.number().int(),
  n_codigooperador_liberacao: z.number().int(),
  motivo_cancelamento: z.string(),
});
/** 409 se houver TEF aprovado não cancelado ou NFC-e autorizada. */
export const vendaEstornarErro = erroFamiliaB;
export type VendaEstornarRequisicao = z.infer<typeof vendaEstornarRequisicao>;
export type VendaEstornarRequisicaoEntrada = z.input<typeof vendaEstornarRequisicao>;
export type VendaEstornarResposta = z.infer<typeof vendaEstornarResposta>;
export type VendaEstornarErro = z.infer<typeof vendaEstornarErro>;

// POST /venda/finalizar — NOVA na V2 (decisoes.md item 1). Família C.
// Confere se os pagamentos cobrem o total (já com desconto) e fecha a venda.
export const vendaFinalizarRequisicao = z.object({
  n_controlecaixa: codigoPositivo,
  n_codigocupom: codigoPositivo,
});
export const vendaFinalizarResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int(),
  msgerro: z.string(),
  n_controlecaixa: z.number().int(),
  n_codigocupom: z.number().int(),
  status: z.literal("closed"),
  total_liquido: z.number().optional(),
  total_pago: z.number().optional(),
  troco: z.number().optional(),
});
/** 404 venda não encontrada / 409 já fechada ou pagamentos insuficientes. */
export const vendaFinalizarErro = erroFamiliaC;
export type VendaFinalizarRequisicao = z.infer<typeof vendaFinalizarRequisicao>;
export type VendaFinalizarRequisicaoEntrada = z.input<typeof vendaFinalizarRequisicao>;
export type VendaFinalizarResposta = z.infer<typeof vendaFinalizarResposta>;
export type VendaFinalizarErro = z.infer<typeof vendaFinalizarErro>;
