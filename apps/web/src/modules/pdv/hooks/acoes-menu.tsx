"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AcaoMenu } from "../nav-items";

export interface AcaoRegistrada {
  executar: () => void;
  habilitada: boolean;
}

interface AcoesMenuValor {
  acoes: Partial<Record<AcaoMenu, AcaoRegistrada>>;
  registrar: (id: AcaoMenu, acao: AcaoRegistrada | null) => void;
  /** "Logout" fica bloqueado com venda aberta (regra do legado). */
  bloquearSaida: boolean;
  setBloquearSaida: (bloquear: boolean) => void;
}

const AcoesMenuContext = createContext<AcoesMenuValor | null>(null);

/**
 * Ponte entre o menu lateral (no layout) e a tela de venda (na página): a tela registra
 * "Nova venda", "Cancelar venda" e "Administrativo TEF"; o menu só chama.
 */
export function AcoesMenuProvider({ children }: { children: ReactNode }) {
  const [acoes, setAcoes] = useState<Partial<Record<AcaoMenu, AcaoRegistrada>>>({});
  const [bloquearSaida, setBloquearSaida] = useState(false);
  const registrar = useCallback((id: AcaoMenu, acao: AcaoRegistrada | null) => {
    setAcoes((atual) => {
      const proximo = { ...atual };
      if (acao) proximo[id] = acao;
      else delete proximo[id];
      return proximo;
    });
  }, []);
  const valor = useMemo(() => ({ acoes, registrar, bloquearSaida, setBloquearSaida }), [acoes, registrar, bloquearSaida]);
  return <AcoesMenuContext.Provider value={valor}>{children}</AcoesMenuContext.Provider>;
}

export function useAcoesMenu(): AcoesMenuValor {
  const valor = useContext(AcoesMenuContext);
  if (!valor) throw new Error("useAcoesMenu precisa estar dentro de AcoesMenuProvider.");
  return valor;
}

/** Registra uma ação do menu enquanto o componente estiver montado. */
export function useRegistrarAcaoMenu(id: AcaoMenu, executar: () => void, habilitada: boolean) {
  const { registrar } = useAcoesMenu();
  useEffect(() => {
    registrar(id, { executar, habilitada });
    return () => registrar(id, null);
  }, [id, executar, habilitada, registrar]);
}
