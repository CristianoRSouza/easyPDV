"use client";

import { useQuery } from "@tanstack/react-query";
import { listarMotoboys } from "../api/delivery-api";

/** Motoboys ativos: cache de 5 min, buscado só com o diálogo aberto. */
export function useMotoboys(enabled = true) {
  return useQuery({ queryKey: ["delivery", "motoboys"], queryFn: listarMotoboys, staleTime: 5 * 60 * 1000, enabled });
}
