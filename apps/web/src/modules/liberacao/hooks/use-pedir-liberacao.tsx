"use client";

import { useCallback, useRef, useState } from "react";
import { SenhaLiberacaoDialog } from "../components/SenhaLiberacaoDialog";
import { pedeLiberacao } from "../lib/liberacao";

export interface Liberacao {
  idLiberacao: number | null;
  codigoOperadorLiberou: number;
}

interface Pedido {
  codigoOperacao: number;
  mensagem: string;
  resolver: (r: Liberacao | null) => void;
}

/**
 * Pedido de liberação como promessa: `pedir(31, "…")` abre o `SenhaLiberacaoDialog` e resolve
 * com a liberação, ou `null` se o operador desistir. `comLiberacao` chama a rota; se a API
 * pedir liberação, pede a senha e repete a chamada com o `id_liberacao`.
 */
export function usePedirLiberacao(venda: { n_controlecaixa?: number; n_codigocupom?: number } | null) {
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const liberado = useRef(false);

  const pedir = useCallback(
    (codigoOperacao: number, mensagem: string) =>
      new Promise<Liberacao | null>((resolver) => {
        liberado.current = false;
        setPedido({ codigoOperacao, mensagem, resolver });
      }),
    [],
  );

  const comLiberacao = useCallback(
    async <R,>(codigoOperacao: number, chamada: (idLiberacao?: number) => Promise<R>): Promise<R | null> => {
      const primeira = await chamada();
      const mensagem = pedeLiberacao(primeira);
      if (!mensagem) return primeira;
      const lib = await pedir(codigoOperacao, mensagem);
      if (!lib) return null;
      return chamada(lib.idLiberacao ?? undefined);
    },
    [pedir],
  );

  const dialogo = pedido ? (
    <SenhaLiberacaoDialog
      open
      codigoOperacao={pedido.codigoOperacao}
      mensagem={pedido.mensagem}
      n_controlecaixa={venda?.n_controlecaixa}
      n_codigocupom={venda?.n_codigocupom}
      onLiberado={(r) => {
        liberado.current = true;
        pedido.resolver(r);
      }}
      onOpenChange={(aberto) => {
        if (aberto) return;
        if (!liberado.current) pedido.resolver(null);
        setPedido(null);
      }}
    />
  ) : null;

  return { pedir, comLiberacao, dialogo };
}
