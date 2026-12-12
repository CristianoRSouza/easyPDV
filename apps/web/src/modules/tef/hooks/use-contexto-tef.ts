"use client";

import { useMemo } from "react";
import { useLoja } from "@/modules/loja/hooks/use-loja";
import { useSessao } from "@/modules/sessao/hooks/use-sessao";
import { useTerminal } from "@/modules/terminal/hooks/use-terminal";

export interface ContextoTef {
  codigoTerminal: number | null;
  codigoLoja: number | null;
  /** Ainda lendo sessão/loja/cookie. */
  carregando: boolean;
}

/**
 * Terminal e loja para o `ativar-pinpad` e os eventos.
 * Correção do legado (decisoes.md item 6): o terminal é o da SESSÃO (token), não o
 * `caixaData` do localStorage; o cookie da máquina só entra se a sessão não trouxer.
 */
export function useContextoTef(): ContextoTef {
  const sessao = useSessao();
  const loja = useLoja();
  const { terminal, carregado } = useTerminal();
  const codigoTerminal = sessao.data?.codigoTerminal ?? terminal ?? null;
  const codigoLoja = loja.data?.codigoLoja ?? sessao.data?.codigoLoja ?? null;
  const carregando = sessao.isLoading || loja.isLoading || !carregado;
  return useMemo(() => ({ codigoTerminal, codigoLoja, carregando }), [codigoTerminal, codigoLoja, carregando]);
}
