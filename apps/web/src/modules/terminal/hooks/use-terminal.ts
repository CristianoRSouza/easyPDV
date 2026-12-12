"use client";

import { useCallback, useEffect, useState } from "react";
import { terminalCookie } from "../api/terminal-cookie";

/**
 * Terminal configurado na máquina. `carregado` fica falso até ler o cookie depois da montagem
 * (o servidor não conhece o `document.cookie`; ler antes causaria diferença de hidratação).
 */
export function useTerminal() {
  const [terminal, setTerminal] = useState<number | null>(null);
  const [carregado, setCarregado] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- leitura pós-montagem do cookie (evita diferença de hidratação)
    setTerminal(terminalCookie.read());
    setCarregado(true);
  }, []);

  const salvar = useCallback((codigo: number) => {
    terminalCookie.save(codigo);
    setTerminal(codigo);
  }, []);

  return { terminal, carregado, salvar };
}
