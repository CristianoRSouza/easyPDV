"use client";

import { useQuery } from "@tanstack/react-query";
import { verificarStatus } from "../api/status-api";

export const STATUS_QUERY_KEY = ["status-servidor"] as const;

/** Polling de 15 s, sem retry (rotas.md §1.1). */
export function useServerStatus() {
  return useQuery({
    queryKey: STATUS_QUERY_KEY,
    queryFn: verificarStatus,
    refetchInterval: 15_000,
    staleTime: 10_000,
    retry: false,
  });
}
