"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { sair } from "../api/sessao-api";

/**
 * Sair encerra a sessão E esvazia o cache: sem isso, o próximo operador da mesma aba
 * veria por um instante os dados de quem saiu.
 */
export function useSair(): () => Promise<void> {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useCallback(async () => {
    await sair();
    queryClient.clear();
    router.replace("/login");
  }, [queryClient, router]);
}
