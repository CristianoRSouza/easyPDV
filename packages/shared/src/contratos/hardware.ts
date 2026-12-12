/**
 * Infra e hardware: status do servidor, balança e impressão não fiscal
 * (rotas.md §1).
 */
import { z } from "zod";
import { erroFamiliaA, numeroFlex, textoFlex } from "./comum";

// GET /status — público. O front não lê o corpo: online = a promise resolveu.
export const statusResposta = z.object({
  status: z.string(), // "online"
});
export type StatusResposta = z.infer<typeof statusResposta>;

// GET /balanca/peso — família A.
export const balancaPesoResposta = z.object({
  success: z.literal(true),
  peso: z.number(),
  unidade: z.string(), // "kg"
});
/** HTTP 500 `{ success:false, erro }`. */
export const balancaPesoErro = erroFamiliaA;
export type BalancaPesoResposta = z.infer<typeof balancaPesoResposta>;
export type BalancaPesoErro = z.infer<typeof balancaPesoErro>;

// POST /impressao/cupom — declarada no legado e nunca chamada (rotas.md §1.3).
export const impressaoCupomRequisicao = z.object({
  comanda: textoFlex,
  produtos: z
    .array(
      z.object({
        descricao: z.string(),
        quantidade: numeroFlex,
        valorUnitario: numeroFlex,
        valorTotal: numeroFlex,
      }),
    )
    .min(1),
  total: numeroFlex,
});
export const impressaoCupomResposta = z.object({ success: z.literal(true) });
export const impressaoCupomErro = erroFamiliaA;
export type ImpressaoCupomRequisicao = z.infer<typeof impressaoCupomRequisicao>;
export type ImpressaoCupomRequisicaoEntrada = z.input<typeof impressaoCupomRequisicao>;
export type ImpressaoCupomResposta = z.infer<typeof impressaoCupomResposta>;
export type ImpressaoCupomErro = z.infer<typeof impressaoCupomErro>;
