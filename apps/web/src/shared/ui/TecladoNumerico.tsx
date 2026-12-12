"use client";

import { Delete, X } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { cn } from "@/shared/ui/cn";

interface TecladoNumericoProps {
  onTecla: (tecla: string) => void;
  onApagar: () => void;
  onLimpar: () => void;
  /** Mostra a tecla "00" (valores em centavos). */
  duploZero?: boolean;
  disabled?: boolean;
  className?: string;
}

const LINHAS = [
  ["7", "8", "9"],
  ["4", "5", "6"],
  ["1", "2", "3"],
];

/** Teclado de toque do PDV (login, valores). Equivale ao `VirtualKeyboard`/`NumericKeypad` do legado. */
export function TecladoNumerico({ onTecla, onApagar, onLimpar, duploZero = false, disabled, className }: TecladoNumericoProps) {
  const tecla = "h-14 text-2xl font-semibold font-heading bg-card/60 border-border hover:bg-primary/15 hover:border-primary/40 hover:text-primary";
  return (
    <div className={cn("grid grid-cols-3 gap-2", className)} role="group" aria-label="Teclado numérico">
      {LINHAS.flat().map((n) => (
        <Button key={n} type="button" variant="outline" className={tecla} disabled={disabled} onClick={() => onTecla(n)}>
          {n}
        </Button>
      ))}
      <Button type="button" variant="outline" className={cn(tecla, "hover:bg-warning/15 hover:text-warning hover:border-warning/40")} disabled={disabled} onClick={onApagar} aria-label="Apagar">
        <Delete className="h-6 w-6" />
      </Button>
      <Button type="button" variant="outline" className={tecla} disabled={disabled} onClick={() => onTecla("0")}>
        0
      </Button>
      {duploZero ? (
        <Button type="button" variant="outline" className={tecla} disabled={disabled} onClick={() => onTecla("00")}>
          00
        </Button>
      ) : (
        <Button type="button" variant="outline" className={cn(tecla, "hover:bg-destructive/15 hover:text-destructive hover:border-destructive/40")} disabled={disabled} onClick={onLimpar} aria-label="Limpar">
          <X className="h-6 w-6" />
        </Button>
      )}
      {duploZero && (
        <Button type="button" variant="outline" className={cn(tecla, "col-span-3 h-11 text-base hover:bg-destructive/15 hover:text-destructive hover:border-destructive/40")} disabled={disabled} onClick={onLimpar}>
          Limpar
        </Button>
      )}
    </div>
  );
}
