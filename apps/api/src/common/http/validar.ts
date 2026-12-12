import type { z } from "zod";
import { ErroDoPdv } from "../erro-do-pdv";

/** Valida o corpo/query com Zod e devolve 400 no envelope padrão com a primeira mensagem. */
export function validar<T extends z.ZodType>(esquema: T, dado: unknown): z.infer<T> {
  const r = esquema.safeParse(dado ?? {});
  if (!r.success) {
    const i = r.error.issues[0];
    const campo = i?.path.join(".");
    throw new ErroDoPdv(campo ? `${campo}: ${i.message}` : (i?.message ?? "Dados inválidos."), 400);
  }
  return r.data;
}
