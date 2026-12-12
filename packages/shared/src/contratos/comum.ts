/**
 * Peças comuns aos contratos: tipos tolerantes para as requisições do front
 * legado, as famílias de envelope (docs/inventario/rotas.md §0.4) e os blocos
 * reutilizados pela venda (TotaisVenda, item).
 *
 * Regra geral: requisições são tolerantes (o front legado manda número como
 * string, datas em formatos variados e campos extras, que são descartados);
 * respostas descrevem exatamente o que o front lê.
 */
import { z } from "zod";

// ---------------------------------------------------------------------------
// Tipos tolerantes para requisições
// ---------------------------------------------------------------------------

const RE_INTEIRO = /^-?\d+$/;
const RE_DECIMAL = /^-?\d+([.,]\d+)?$/;

/** Inteiro que pode chegar como número ou como string numérica ("12"). */
export const inteiroFlex = z.union([
  z.number().int(),
  z
    .string()
    .trim()
    .regex(RE_INTEIRO, "Esperado um número inteiro")
    .transform(Number),
]);

/** Decimal que pode chegar como número ou string ("10.5" ou "10,5"). */
export const numeroFlex = z.union([
  z.number(),
  z
    .string()
    .trim()
    .regex(RE_DECIMAL, "Esperado um número")
    .transform((s) => Number(s.replace(",", "."))),
]);

/** Texto que o legado às vezes manda como número (códigos). Sai sempre string. */
export const textoFlex = z.union([z.string(), z.number().transform(String)]);

/** Booleano que pode chegar como `true`/`false`, "true"/"false" ou "S"/"N". */
export const booleanoFlex = z.union([
  z.boolean(),
  z.enum(["true", "false", "S", "N"]).transform((v) => v === "true" || v === "S"),
]);

/** Flag "S"/"N" do Firebird. */
export const simNao = z.enum(["S", "N"]);

/**
 * Data aceita pelas rotas (decisoes.md item 6): "YYYY-MM-DD",
 * "YYYY-MM-DDTHH:mm:ss" (sem fuso, calculada em UTC pelo legado) e ISO completo
 * com milissegundos e fuso ("2025-01-01T15:00:00.000Z").
 */
export const dataFlex = z
  .string()
  .trim()
  .regex(
    /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})?)?$/,
    "Data inválida",
  );

/** Data opcional que o legado manda como "" quando não informada. */
export const dataOuVazio = z.union([dataFlex, z.literal("")]);

/**
 * Identificador da liberação por senha (decisoes.md item 8). Campo novo da
 * V2, sempre opcional nas rotas protegidas. Sai como string.
 */
export const idLiberacao = z.union([
  z.string().trim().min(1),
  z.number().int().positive().transform(String),
]);

/** Códigos de venda: `n_controlecaixa` / `n_codigocupom` (inteiros positivos). */
export const codigoPositivo = inteiroFlex.pipe(z.number().int().positive());

// ---------------------------------------------------------------------------
// Famílias de envelope (rotas.md §0.4) — formato de ERRO de cada família
// ---------------------------------------------------------------------------

/** Família A — `{ success:false, erro }`. */
export const erroFamiliaA = z.object({
  success: z.literal(false),
  erro: z.string(),
});

/** Família B — `{ success:false, statusCode, msgErro }`. */
export const erroFamiliaB = z.object({
  success: z.literal(false),
  statusCode: z.number().int(),
  msgErro: z.string(),
});

/** Família C — `{ success:false, statuscode, msgerro }` (tudo minúsculo). */
export const erroFamiliaC = z.object({
  success: z.literal(false),
  statuscode: z.number().int(),
  msgerro: z.string(),
});

/** Família C' — `{ success:false, statuscode, erro }` (só `PUT /venda/desconto`). */
export const erroFamiliaCLinha = z.object({
  success: z.literal(false),
  statuscode: z.number().int(),
  erro: z.string(),
});

/**
 * Erro não tratado (middleware global do Delphi): HTTP 500
 * `{ status, mensagem }`. O front não lê, mas a API devolve igual.
 */
export const erroGlobal = z.object({
  status: z.number().int(),
  mensagem: z.string(),
});

export type ErroFamiliaA = z.infer<typeof erroFamiliaA>;
export type ErroFamiliaB = z.infer<typeof erroFamiliaB>;
export type ErroFamiliaC = z.infer<typeof erroFamiliaC>;
export type ErroFamiliaCLinha = z.infer<typeof erroFamiliaCLinha>;
export type ErroGlobal = z.infer<typeof erroGlobal>;

/** Identificador da família de envelope de cada rota. */
export type FamiliaEnvelope =
  | "A"
  | "B"
  | "B'"
  | "C"
  | "C'"
  | "D"
  | "C+E"
  | "agente"
  | "livre";

// ---------------------------------------------------------------------------
// Blocos da venda reutilizados (rotas.md §6.3, §6.7)
// ---------------------------------------------------------------------------

/** Valores de um item da venda. */
export const valoresItemVenda = z.object({
  quantidade: z.number(),
  preco_unitario_bruto: z.number(),
  preco_unitario_liquido: z.number(),
  total_item_bruto: z.number(),
  desconto: z.number(),
  acrescimo: z.number(),
  total_item_liquido: z.number(),
});

/** Item devolvido por `/venda/item/add`, `PUT /venda/item` e `PUT /venda/desconto`. */
export const itemVenda = z.object({
  n_controlecaixa: z.number().int(),
  n_codigocupom: z.number().int(),
  n_itemproduto: z.number().int(),
  n_codigoproduto: z.number().int(),
  str_codigoproduto: z.string(),
  str_descricao: z.string(),
  valores: valoresItemVenda,
});

/** Bloco `TotaisVenda` (rotas.md §6.7). Descontos com sinal: negativo = desconto. */
export const totaisVenda = z.object({
  success: z.boolean(),
  n_controlecaixa: z.number().int(),
  n_codigocupom: z.number().int(),
  totais: z.object({
    total_bruto: z.number(),
    total_liquido: z.number(),
    total_custo: z.number(),
    total_outros_receb: z.number(),
    qtd_itens: z.number(),
    qtd_mercadorias: z.number(),
  }),
  descontos: z.object({
    desc_acre_porc_prod: z.number(),
    desc_acre_dinh_prod: z.number(),
    desc_acre_porc_serv: z.number(),
    desc_acre_dinh_serv: z.number(),
    str_tipo_desconto: z.string().optional(),
  }),
});

export type ValoresItemVenda = z.infer<typeof valoresItemVenda>;
export type ItemVenda = z.infer<typeof itemVenda>;
export type TotaisVenda = z.infer<typeof totaisVenda>;

/** Cliente consumidor final do legado. */
export const CLIENTE_CONSUMIDOR = { codigo: "9-9999", nome: "CONSUMIDOR" } as const;
