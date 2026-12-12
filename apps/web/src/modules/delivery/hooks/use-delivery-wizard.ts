"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { passosDelivery, type PassoDelivery } from "../lib/delivery";

/** Passo atual do wizard; o passo "cliente" entra só quando o telefone achou vários cadastros. */
export function useDeliveryWizard(aberto: boolean) {
  const [comSelecao, setComSelecao] = useState(false);
  const [indice, setIndice] = useState(0);
  const passos = useMemo(() => passosDelivery(comSelecao), [comSelecao]);

  useEffect(() => {
    if (aberto) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicia a cada abertura
      setIndice(0);
      setComSelecao(false);
    }
  }, [aberto]);

  const passo: PassoDelivery = passos[indice] ?? "valor";
  const total = passos.length;
  const avancar = useCallback(() => setIndice((i) => Math.min(i + 1, total - 1)), [total]);
  const voltar = useCallback(() => setIndice((i) => Math.max(0, i - 1)), []);

  /** Sai do passo Telefone: com ou sem a seleção de cliente no meio. */
  const sairDoTelefone = useCallback((selecionar: boolean) => {
    setComSelecao(selecionar);
    setIndice(2);
  }, []);

  return { passos, indice, passo, avancar, voltar, sairDoTelefone, ultimo: indice === passos.length - 1 };
}
