"use client";

import { useQuery } from "@tanstack/react-query";
import { operadorAtual } from "../api/sessao-api";

export const SESSAO_QUERY_KEY = ["sessao"] as const;

/** Operador logado (lido do token pelo BFF). Não muda durante a sessão. */
export function useSessao() {
  return useQuery({ queryKey: SESSAO_QUERY_KEY, queryFn: operadorAtual, staleTime: Infinity });
}
