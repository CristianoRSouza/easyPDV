import { Logger } from "@nestjs/common";
import { ErroDoPdv } from "../../../common/erro-do-pdv";

/**
 * Famílias de envelope de ERRO das rotas de venda, pagamento e TEF (docs/contratos.md):
 * - A  `{ success:false, erro }`                       (/venda/nova)
 * - B  `{ success:false, statusCode, msgErro }`        (B' itens/estorno; "B-data" acrescenta `data:null`)
 * - C  `{ success:false, statuscode, msgerro }`        (formapagto, tef, /venda/aberta, /venda/finalizar)
 * - C' `{ success:false, statuscode, erro }`           (PUT /venda/desconto)
 * Os serviços lançam `ErroDoPdv(msg, status)`; o controller reembrulha no formato da rota.
 */
export type Familia = "A" | "B" | "B-data" | "C" | "C'";

export function corpoDeErro(familia: Familia, msg: string, status: number): Record<string, unknown> {
  switch (familia) {
    case "A":
      return { success: false, erro: msg };
    case "B":
      return { success: false, statusCode: status, msgErro: msg };
    case "B-data":
      return { success: false, statusCode: status, msgErro: msg, data: null };
    case "C":
      return { success: false, statuscode: status, msgerro: msg };
    case "C'":
      return { success: false, statuscode: status, erro: msg };
  }
}

const log = new Logger("VendaPagamentoTef");
export const MSG_ERRO_INTERNO = "Erro interno no servidor do PDV.";

/**
 * Roda o handler e devolve qualquer erro no envelope da família: `ErroDoPdv` mantém mensagem e
 * status; erro inesperado vira 500 (logado, sem detalhes para o cliente).
 */
export async function naFamilia<T>(familia: Familia, fn: () => Promise<T>, extra?: (status: number) => Record<string, unknown>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ErroDoPdv) {
      throw new ErroDoPdv(e.message, e.status, { ...corpoDeErro(familia, e.message, e.status), ...(extra?.(e.status) ?? {}) });
    }
    log.error(e instanceof Error ? (e.stack ?? e.message) : String(e));
    throw new ErroDoPdv(MSG_ERRO_INTERNO, 500, { ...corpoDeErro(familia, MSG_ERRO_INTERNO, 500), ...(extra?.(500) ?? {}) });
  }
}
