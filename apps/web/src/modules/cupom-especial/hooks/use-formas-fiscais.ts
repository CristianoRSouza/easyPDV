"use client";

import { useQuery } from "@tanstack/react-query";
import { listarFormasFiscais } from "../api/cupom-especial-api";

/** Formas fiscais da NFC-e (cache de 5 min, como o `useFormasPagamentoNFCe` legado). */
export function useFormasFiscais(enabled = true) {
  return useQuery({ queryKey: ["nfce", "formas-fiscais"], queryFn: listarFormasFiscais, staleTime: 5 * 60 * 1000, enabled });
}
