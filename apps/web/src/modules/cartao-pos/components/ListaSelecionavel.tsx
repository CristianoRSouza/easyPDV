"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { Check, Loader2, Search } from "lucide-react";
import { Input } from "@/shared/ui/primitives/input";
import { cn } from "@/shared/ui/cn";
import { filtrarPorTexto } from "../lib/opcoes";

interface ListaSelecionavelProps<T> {
  itens: T[];
  chave: (item: T) => string;
  rotulo: (item: T) => string;
  selecionado: string | null;
  /** `avancar` = Enter/duplo clique: escolhe e vai para o próximo passo. */
  onEscolher: (item: T, avancar: boolean) => void;
  onVoltar: () => void;
  carregando?: boolean;
  vazio: string;
  rotuloFiltro: string;
  destaque?: (item: T) => string | null;
}

/**
 * Lista com filtro e navegação por teclado do wizard (porta da navegação do legado):
 * ↓/↑ percorrem, Enter/→ escolhe e avança, ← volta; do filtro, ↓ entra na lista.
 */
export function ListaSelecionavel<T>({ itens, chave, rotulo, selecionado, onEscolher, onVoltar, carregando, vazio, rotuloFiltro, destaque }: ListaSelecionavelProps<T>) {
  const [filtro, setFiltro] = useState("");
  const listaRef = useRef<HTMLDivElement>(null);
  const visiveis = filtrarPorTexto(itens, filtro, rotulo);

  const botoes = () => Array.from(listaRef.current?.querySelectorAll<HTMLButtonElement>("button[data-item]") ?? []);
  const focar = (indice: number) => {
    const lista = botoes();
    lista[Math.max(0, Math.min(lista.length - 1, indice))]?.focus();
  };

  const teclaItem = (e: KeyboardEvent<HTMLButtonElement>, item: T, indice: number) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      focar(indice + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (indice === 0) document.getElementById(`filtro-${rotuloFiltro}`)?.focus();
      else focar(indice - 1);
    } else if (e.key === "Enter" || e.key === "ArrowRight") {
      e.preventDefault();
      e.stopPropagation();
      onEscolher(item, true);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      onVoltar();
    }
  };

  const indiceSelecionado = visiveis.findIndex((i) => chave(i) === selecionado);

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={`filtro-${rotuloFiltro}`}
          aria-label={rotuloFiltro}
          placeholder={rotuloFiltro}
          className="pl-9"
          value={filtro}
          onChange={(e) => setFiltro(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || (e.key === "Enter" && visiveis.length > 0)) {
              e.preventDefault();
              e.stopPropagation();
              if (e.key === "Enter" && visiveis.length === 1 && visiveis[0]) onEscolher(visiveis[0], true);
              else focar(0);
            }
          }}
        />
      </div>
      <div ref={listaRef} role="listbox" aria-label={rotuloFiltro} className="grid max-h-72 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
        {carregando ? (
          <div className="col-span-full flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : visiveis.length === 0 ? (
          <p className="col-span-full py-8 text-center text-sm text-muted-foreground">{vazio}</p>
        ) : (
          visiveis.map((item, i) => {
            const ativo = chave(item) === selecionado;
            const extra = destaque?.(item);
            return (
              <button
                key={chave(item)}
                type="button"
                data-item
                role="option"
                aria-selected={ativo}
                autoFocus={i === (indiceSelecionado >= 0 ? indiceSelecionado : 0)}
                onClick={() => onEscolher(item, false)}
                onDoubleClick={() => onEscolher(item, true)}
                onKeyDown={(e) => teclaItem(e, item, i)}
                className={cn(
                  "flex min-h-12 items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  ativo ? "border-primary bg-primary/15 text-primary" : "border-border bg-background/40 hover:border-primary/40 hover:bg-primary/10",
                )}
              >
                <span className="truncate">{rotulo(item)}</span>
                <span className="flex items-center gap-2">
                  {extra && <span className="rounded border border-border px-1.5 text-[10px] uppercase text-muted-foreground">{extra}</span>}
                  {ativo && <Check className="h-4 w-4" />}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
