"use client";

import { useQuery } from "@tanstack/react-query";
import { listarProdutos } from "../api/produtos-api";

export const PRODUTOS_KEY = ["produtos", "pdv"] as const;

/** Catálogo do PDV, cache de 5 min como no legado. */
export function useProdutos() {
  return useQuery({ queryKey: PRODUTOS_KEY, queryFn: listarProdutos, staleTime: 5 * 60 * 1000 });
}
