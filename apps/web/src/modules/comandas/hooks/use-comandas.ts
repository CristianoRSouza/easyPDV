"use client";

import { useQuery } from "@tanstack/react-query";
import { listarComandas } from "../api/comandas-api";

export const COMANDAS_KEY = ["comandas", "pdv"] as const;

/** Comandas abertas, atualizadas a cada 60 s (legado: `useComandasPDV`). */
export function useComandas() {
  return useQuery({ queryKey: COMANDAS_KEY, queryFn: listarComandas, refetchInterval: 60_000 });
}
