import { Logger } from "@nestjs/common";
import type { z } from "zod";
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import { validar } from "../../../common/http/validar";

/**
 * Famílias de envelope de ERRO das rotas legadas (docs/contratos.md "Famílias de envelope").
 * Usado pelos módulos do API-1 (auth, liberacao, loja, caixa, catalogo, cliente, hardware).
 *
 * - A: `{ success:false, erro }`
 * - B: `{ success:false, statusCode, msgErro }`
 * - C: `{ success:false, statuscode, msgerro }`
 * - D-error: `{ success:false, error }` (erro do `/produtos/pdv` e do `/cliente/consultar`)
 * - multi: todas as grafias juntas — para erros de serviço compartilhado (LiberacaoService) que
 *   sobem por rotas de famílias diferentes (B', C, C').
 */
export type Familia = "A" | "B" | "C" | "D-error" | "multi";

export function corpoDeErro(familia: Familia, msg: string, status: number): Record<string, unknown> {
  switch (familia) {
    case "A":
      return { success: false, erro: msg };
    case "B":
      return { success: false, statusCode: status, msgErro: msg };
    case "C":
      return { success: false, statuscode: status, msgerro: msg };
    case "D-error":
      return { success: false, statusCode: status, msgErro: msg, error: msg };
    case "multi":
      return { success: false, statusCode: status, statuscode: status, msgErro: msg, msgerro: msg, erro: msg };
  }
}

/** Atalho: erro de negócio já no envelope da família. */
export function erroNaFamilia(familia: Familia, msg: string, status: number): ErroDoPdv {
  return new ErroDoPdv(msg, status, corpoDeErro(familia, msg, status));
}

/** `validar()` do common, mas com o 400 no envelope da família da rota. */
export function validarNaFamilia<T extends z.ZodType>(familia: Familia, esquema: T, dado: unknown): z.infer<T> {
  try {
    return validar(esquema, dado);
  } catch (e) {
    if (e instanceof ErroDoPdv) throw erroNaFamilia(familia, e.message, e.status);
    throw e;
  }
}

const log = new Logger("Api1");
export const MSG_ERRO_INTERNO = "Erro interno no servidor do PDV.";

/**
 * Roda o handler e converte erro inesperado em 500 no envelope da família (o filtro global
 * devolveria `{statusCode, msgErro, erro}`, que não é o formato de C nem de D).
 * `ErroDoPdv` passa direto: o serviço já montou o corpo.
 */
export async function naFamilia<T>(familia: Familia | { corpo: unknown }, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ErroDoPdv) throw e;
    log.error(e instanceof Error ? (e.stack ?? e.message) : String(e));
    const corpo = typeof familia === "object" ? familia.corpo : corpoDeErro(familia, MSG_ERRO_INTERNO, 500);
    throw new ErroDoPdv(MSG_ERRO_INTERNO, 500, corpo as Record<string, unknown>);
  }
}

export const simNao = (b: boolean): "S" | "N" => (b ? "S" : "N");
