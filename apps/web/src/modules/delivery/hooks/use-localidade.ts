"use client";

import { useQuery } from "@tanstack/react-query";
import { listarCidades, listarUfs } from "../api/localidade-api";

/** UFs mudam raramente: cache de 1 h, como o `useEstadosBrasileiros` legado. */
export function useUfs(enabled = true) {
  return useQuery({ queryKey: ["localidade", "ufs"], queryFn: listarUfs, staleTime: 60 * 60 * 1000, enabled });
}

export function useCidades(uf: string | null | undefined) {
  const sigla = (uf ?? "").trim().toUpperCase();
  return useQuery({
    queryKey: ["localidade", "cidades", sigla],
    queryFn: () => listarCidades(sigla),
    enabled: sigla.length === 2,
    staleTime: 60 * 60 * 1000,
  });
}
