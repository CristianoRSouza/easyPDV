"use client";

import { useCallback } from "react";
import type { TefEventosRequisicaoEntrada } from "@easypdv/shared";
import { registrarEventoTef } from "../api/tef-api";
import { enfileirarEvento, gravarFilaEventos, lerFilaEventos } from "../lib/fila-eventos";
import { comRetentativa } from "../lib/retentativa";
import { useContextoTef } from "./use-contexto-tef";

/** Reenvia os eventos que ficaram na fila local. Para no primeiro que falhar. */
export async function reenviarFilaEventos(): Promise<void> {
  const fila = lerFilaEventos();
  if (!fila.length) return;
  const restantes = [...fila];
  while (restantes.length) {
    const evento = restantes[0]!;
    try {
      const r = await registrarEventoTef(evento);
      if (!r.ok) break;
    } catch {
      break;
    }
    restantes.shift();
  }
  gravarFilaEventos(restantes);
}

/**
 * Registra no backend (`POST /tef/eventos`) uma operação feita no pinpad, completando
 * terminal e loja. Se não der (rede/servidor), guarda na fila local para reenviar depois.
 * Devolve `true` quando o backend gravou.
 */
export function useRegistrarEventoTef() {
  const { codigoTerminal, codigoLoja } = useContextoTef();
  return useCallback(
    async (evento: TefEventosRequisicaoEntrada): Promise<boolean> => {
      const completo: TefEventosRequisicaoEntrada = {
        ...(codigoTerminal ? { codigo_terminal: codigoTerminal } : {}),
        ...(codigoLoja ? { CodigoLoja: codigoLoja } : {}),
        ...evento,
      };
      const r = await comRetentativa(() => registrarEventoTef(completo), { tentativas: 2 });
      if (r.ok) {
        void reenviarFilaEventos();
        return true;
      }
      enfileirarEvento(completo);
      return false;
    },
    [codigoTerminal, codigoLoja],
  );
}
