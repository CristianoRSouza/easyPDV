"use client";

import { useQuery } from "@tanstack/react-query";
import { obterLoja } from "../api/loja-api";

export const LOJA_QUERY_KEY = ["loja", "pdv"] as const;

/** Dados da loja do PDV. Mudam raramente: cache de 1 h, como no legado. */
export function useLoja() {
  return useQuery({ queryKey: LOJA_QUERY_KEY, queryFn: obterLoja, staleTime: 60 * 60 * 1000 });
}
