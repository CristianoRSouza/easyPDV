/**
 * Loja local do PDV (rotas.md §3.1). Família A.
 *
 * decisoes.md item 9: a V2 devolve também `estado`, `cidade`, `codigocidade`
 * (tudo minúsculo) e `cep`, que o Delivery e a NFC-e leem.
 */
import { z } from "zod";
import { erroFamiliaA } from "./comum";

// GET /loja/pdv
export const lojaInfo = z.object({
  codigoLoja: z.number().int(),
  razaoSocial: z.string(),
  cnpj: z.string(),
  codigocidade: z.string().optional(),
  cidade: z.string().optional(),
  estado: z.string().optional(),
  cep: z.string().optional(),
});
export const lojaPdvResposta = z.object({
  success: z.literal(true),
  loja: lojaInfo,
});
/** 404 "Nenhuma loja local encontrada (str_lojalocal = 'S')" / 500. */
export const lojaPdvErro = erroFamiliaA;
export type LojaInfo = z.infer<typeof lojaInfo>;
export type LojaPdvResposta = z.infer<typeof lojaPdvResposta>;
export type LojaPdvErro = z.infer<typeof lojaPdvErro>;
