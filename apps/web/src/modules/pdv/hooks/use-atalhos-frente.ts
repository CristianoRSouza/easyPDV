"use client";

import { useEffect, useRef } from "react";

interface Atalhos {
  /** Desliga tudo (checkout aberto: lá F3 é TEF). */
  ativo: boolean;
  onF3: () => void;
  onF7: () => void;
  onF9: () => void;
}

/**
 * F3 finalizar, F7 desconto, F9 cliente — os mesmos do legado (`Cart.tsx:128-147`,
 * `Index.tsx:159-169`). Com um diálogo aberto, as teclas ficam com ele.
 */
export function useAtalhosFrente(a: Atalhos) {
  const ref = useRef(a);
  ref.current = a;
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const { ativo, onF3, onF7, onF9 } = ref.current;
      if (!ativo || !["F3", "F7", "F9"].includes(e.key)) return;
      e.preventDefault();
      if (document.querySelector("[role='dialog']")) return;
      if (e.key === "F3") onF3();
      else if (e.key === "F7") onF7();
      else onF9();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
