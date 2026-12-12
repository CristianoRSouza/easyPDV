"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { abrirCaixa, obterDadosAbertura, obterStatusCaixa } from "../api/caixa-api";
import type { AbrirCaixaEntrada } from "../api/tipos";

export const CAIXA_STATUS_KEY = ["caixa", "status"] as const;
export const CAIXA_ABERTURA_KEY = ["caixa", "abertura"] as const;

/** Caixa do terminal da sessão: polling de 30 s (rotas.md §3.2). */
export function useCaixaStatus() {
  return useQuery({ queryKey: CAIXA_STATUS_KEY, queryFn: obterStatusCaixa, refetchInterval: 30_000 });
}

/**
 * Terminal, data/hora do servidor, próximo controle e saldo anterior. Usado no diálogo de
 * abertura e, com o caixa aberto, para mostrar o nome do terminal (o legado guardava isso
 * em `caixaData` no localStorage; aqui fica no cache, invalidado quando o controle muda).
 */
export function useDadosAbertura(enabled = true, nControleCaixa?: number) {
  return useQuery({
    queryKey: [...CAIXA_ABERTURA_KEY, nControleCaixa ?? null],
    queryFn: obterDadosAbertura,
    enabled,
    staleTime: 0,
  });
}

export function useAbrirCaixa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (entrada: AbrirCaixaEntrada) => abrirCaixa(entrada),
    onSuccess: (resposta) => {
      if (resposta?.success) {
        void queryClient.invalidateQueries({ queryKey: CAIXA_STATUS_KEY });
        void queryClient.invalidateQueries({ queryKey: CAIXA_ABERTURA_KEY });
      }
    },
  });
}
