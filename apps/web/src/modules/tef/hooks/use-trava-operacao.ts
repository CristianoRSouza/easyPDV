"use client";

import { useCallback, useRef, useState } from "react";

/**
 * Uma operação de cada vez. A trava é um `ref` (síncrono): dois cliques no mesmo tick, ou
 * Enter repetido, não disparam duas cobranças — o `disabled` do botão sozinho não basta,
 * porque só vale depois do próximo render.
 */
export function useTravaOperacao() {
  const travado = useRef(false);
  const [ocupado, setOcupado] = useState(false);
  const executar = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    if (travado.current) return undefined;
    travado.current = true;
    setOcupado(true);
    try {
      return await fn();
    } finally {
      travado.current = false;
      setOcupado(false);
    }
  }, []);
  return { ocupado, executar, travado };
}
