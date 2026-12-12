"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, type KeyboardEvent } from "react";
import { Hash, Receipt, Search } from "lucide-react";
import { Input } from "@/shared/ui/primitives/input";

export interface BarraBuscaRef {
  focar: () => void;
}

interface BarraBuscaProps {
  valor: string;
  onChange: (valor: string) => void;
  /** Enter no campo (código, EAN, descrição ou `N*M`). */
  onEnter: (texto: string) => void;
  quantidade: number;
  onAbrirQuantidade: () => void;
  comanda: string;
  onAbrirComanda: () => void;
  /** Mantém o foco no campo (desligar com diálogo aberto ou no checkout). */
  manterFoco: boolean;
}

const editavel = (el: Element | null) =>
  !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.hasAttribute("contenteditable"));

/**
 * Porta do `SearchBar.tsx`: busca com foco constante (o leitor de código de barras "digita"
 * aqui e termina com Enter), comanda e quantidade (`+` abre o teclado de quantidade).
 */
export const BarraBusca = forwardRef<BarraBuscaRef, BarraBuscaProps>(function BarraBusca(
  { valor, onChange, onEnter, quantidade, onAbrirQuantidade, comanda, onAbrirComanda, manterFoco },
  ref,
) {
  const input = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => ({ focar: () => input.current?.focus() }), []);

  // Mesmo comportamento do legado (`SearchBar.tsx:37-82`), sem roubar o foco de diálogos
  // nem de outros campos: volta para a busca a cada 1 s e ao voltar para a janela.
  useEffect(() => {
    if (!manterFoco) return;
    const recuperar = () => {
      if (document.querySelector("[role='dialog']")) return;
      if (!editavel(document.activeElement)) input.current?.focus();
    };
    recuperar();
    const intervalo = setInterval(() => document.hasFocus() && recuperar(), 1000);
    window.addEventListener("focus", recuperar);
    return () => {
      clearInterval(intervalo);
      window.removeEventListener("focus", recuperar);
    };
  }, [manterFoco]);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "+") {
      e.preventDefault();
      onAbrirQuantidade();
    } else if (e.key === "Enter") {
      e.preventDefault();
      onEnter(valor);
    }
  };

  return (
    <div className="flex gap-3 rounded-xl border border-border bg-card/60 p-3">
      <label className="flex-[2] space-y-1.5">
        <span className="text-xs font-semibold uppercase tracking-wide">Buscar produto</span>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={input}
            aria-label="Buscar produto"
            placeholder="Código, código de barras ou descrição (N*M = quantidade)"
            value={valor}
            autoComplete="off"
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKeyDown}
            className="h-11 pl-10"
          />
        </div>
      </label>
      <label className="w-32 space-y-1.5">
        <span className="text-xs font-semibold uppercase tracking-wide">Comanda</span>
        <div className="relative">
          <Receipt className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input readOnly aria-label="Comanda" placeholder="Nº" value={comanda} onClick={onAbrirComanda} className="h-11 cursor-pointer pl-10" />
        </div>
      </label>
      <label className="w-32 space-y-1.5">
        <span className="text-xs font-semibold uppercase tracking-wide">(+) Qtd</span>
        <div className="relative">
          <Hash className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            readOnly
            aria-label="Quantidade"
            value={quantidade.toLocaleString("pt-BR", { maximumFractionDigits: 3 })}
            onClick={onAbrirQuantidade}
            className="h-11 cursor-pointer pl-10 text-center font-bold"
          />
        </div>
      </label>
    </div>
  );
});
