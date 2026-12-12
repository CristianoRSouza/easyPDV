"use client";

import type { KeyboardEvent, ReactNode, RefObject } from "react";
import { cn } from "@/shared/ui/cn";

/** Checkbox nativo com os tokens do tema (o kit de primitivos não tem Checkbox). */
export function CaixaMarcar({ id, checked, onChange, disabled, children }: { id: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; children: ReactNode }) {
  return (
    <label htmlFor={id} className={cn("flex cursor-pointer items-center gap-2 text-sm", disabled && "cursor-not-allowed opacity-50")}>
      <input id={id} type="checkbox" className="h-4 w-4 accent-primary" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

type Alvo = RefObject<HTMLElement | null> | undefined;

/**
 * Navegação de teclado entre campos do legado: Enter/→ (ou ↓) avança, ← (ou ↑) volta.
 * `vertical` usa ↑/↓ (cheque); senão ←/→ (entrada e parcelas).
 */
export function navegar(e: KeyboardEvent, proximo: Alvo, anterior?: Alvo, vertical = false) {
  const avancar = e.key === "Enter" || e.key === (vertical ? "ArrowDown" : "ArrowRight");
  const voltar = e.key === (vertical ? "ArrowUp" : "ArrowLeft");
  if (avancar && proximo?.current) {
    e.preventDefault();
    proximo.current.focus();
  } else if (voltar && anterior?.current) {
    e.preventDefault();
    anterior.current.focus();
  }
}
