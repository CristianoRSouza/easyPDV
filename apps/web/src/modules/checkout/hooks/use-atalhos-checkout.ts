"use client";

import { useEffect, useRef } from "react";

export interface AcoesAtalho {
  dinheiro: () => void;
  cartaoPOS: () => void;
  cartaoTEF: () => void;
  pix: () => void;
  confirmar: () => void;
  voltar: () => void;
}

const ehCampo = (alvo: EventTarget | null) =>
  alvo instanceof HTMLElement && (alvo.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(alvo.tagName));
/** No botão focado o Enter já vira clique nativo. */
const ehCampoOuBotao = (alvo: EventTarget | null) => ehCampo(alvo) || (alvo instanceof HTMLElement && ["BUTTON", "A"].includes(alvo.tagName));

/**
 * F1 dinheiro, F2 POS, F3 TEF, F4 PIX, Enter confirma, Esc volta. Desligado com qualquer
 * diálogo aberto. Correção do legado: o F2 chamava `handleSelectMethod("card-pos")` sem a forma
 * carregada e não abria nada; aqui abre o POS.
 */
export function useAtalhosCheckout(ativo: boolean, acoes: AcoesAtalho) {
  const ref = useRef(acoes);
  useEffect(() => {
    ref.current = acoes;
  });

  useEffect(() => {
    if (!ativo) return;
    const aoTeclar = (e: KeyboardEvent) => {
      // Um diálogo do Radix aberto (inclusive de outro módulo) tem a prioridade do teclado.
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      const a = ref.current;
      const mapa: Record<string, (() => void) | undefined> = { F1: a.dinheiro, F2: a.cartaoPOS, F3: a.cartaoTEF, F4: a.pix };
      const acao = mapa[e.key];
      if (acao) {
        e.preventDefault();
        acao();
        return;
      }
      if (e.key === "Enter" && !ehCampoOuBotao(e.target)) {
        e.preventDefault();
        a.confirmar();
      } else if (e.key === "Escape" && !ehCampo(e.target)) {
        e.preventDefault();
        a.voltar();
      }
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [ativo]);
}
