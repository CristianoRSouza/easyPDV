"use client";

import { useQuery } from "@tanstack/react-query";
import { listarBancos, listarContasEmpresa } from "../api/parcelamento-api";

/** Contas da empresa (cache de 5 min, como o `useContasBancarias` legado). */
export function useContasEmpresa(enabled: boolean) {
  return useQuery({ queryKey: ["parcelamento", "contas-empresa"], queryFn: listarContasEmpresa, enabled, staleTime: 5 * 60 * 1000 });
}

/** Bancos FEBRABAN para o cheque. */
export function useBancos(enabled: boolean) {
  return useQuery({ queryKey: ["parcelamento", "bancos"], queryFn: listarBancos, enabled, staleTime: 5 * 60 * 1000 });
}
