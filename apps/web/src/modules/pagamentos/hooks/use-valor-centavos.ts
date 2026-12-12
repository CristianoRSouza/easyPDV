"use client";

import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import { apagarCentavos, digitarCentavos } from "../lib/centavos";

/**
 * Valor digitado em centavos (toque ou teclado físico), compartilhado pelos diálogos de valor
 * (AddPayment, Cupom especial, Delivery, POS, Parcelamento). A cada abertura volta para
 * `inicial`; a primeira tecla substitui o valor pré-preenchido, como no legado.
 */
export function useValorCentavos(inicial: number, aberto: boolean) {
  const [centavos, setCentavos] = useState(inicial);
  const [tocado, setTocado] = useState(false);

  useEffect(() => {
    if (aberto) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicia a cada abertura
      setCentavos(inicial);
      setTocado(false);
    }
  }, [aberto, inicial]);

  const digitar = useCallback(
    (tecla: string) => {
      setCentavos((atual) => digitarCentavos(atual, tecla, !tocado));
      setTocado(true);
    },
    [tocado],
  );
  const apagar = useCallback(() => {
    setTocado(true);
    setCentavos(apagarCentavos);
  }, []);
  const limpar = useCallback(() => {
    setTocado(true);
    setCentavos(0);
  }, []);
  const definir = useCallback((valor: number) => {
    setTocado(true);
    setCentavos(Math.max(0, Math.round(valor)));
  }, []);

  /** Dígitos, Backspace e Delete. Devolve `true` se tratou a tecla. */
  const tratarTecla = useCallback(
    (e: KeyboardEvent): boolean => {
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        digitar(e.key);
        return true;
      }
      if (e.key === "Backspace") {
        e.preventDefault();
        apagar();
        return true;
      }
      if (e.key === "Delete") {
        e.preventDefault();
        limpar();
        return true;
      }
      return false;
    },
    [apagar, digitar, limpar],
  );

  return { centavos, tocado, digitar, apagar, limpar, definir, tratarTecla };
}
