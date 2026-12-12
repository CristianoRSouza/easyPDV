"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import { Check, Loader2, X, type LucideIcon } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { Input } from "@/shared/ui/primitives/input";
import { TecladoNumerico } from "@/shared/ui/TecladoNumerico";

interface NsuKeypadStepProps {
  rotulo: string;
  nsu: string;
  onChange: (nsu: string) => void;
  onConfirmar: () => void;
  onCancelar: () => void;
  textoConfirmar: string;
  iconeConfirmar?: LucideIcon;
  ocupado?: boolean;
  destrutivo?: boolean;
}

const MAX_DIGITOS = 20;

/**
 * Digitação de NSU (teclado físico ou de toque), parametrizada para reimpressão e
 * cancelamento — no legado eram dois blocos quase iguais (TEFAdminDialog.tsx:810-1046).
 */
export function NsuKeypadStep({ rotulo, nsu, onChange, onConfirmar, onCancelar, textoConfirmar, iconeConfirmar: Icone = Check, ocupado, destrutivo }: NsuKeypadStepProps) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const t = setTimeout(() => ref.current?.focus(), 50);
    return () => clearTimeout(t);
  }, []);

  const definir = (v: string) => onChange(v.replace(/\D/g, "").slice(0, MAX_DIGITOS));
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      if (!ocupado) onConfirmar();
    }
  };

  return (
    <div className="grid gap-6 rounded-xl border border-border bg-background/40 p-6 md:grid-cols-2">
      <div className="flex flex-col justify-center gap-4">
        <label htmlFor="tef-nsu" className="text-sm font-medium text-muted-foreground">
          {rotulo}
        </label>
        <Input
          id="tef-nsu"
          ref={ref}
          inputMode="numeric"
          autoComplete="off"
          value={nsu}
          disabled={ocupado}
          onChange={(e) => definir(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Digite o NSU"
          className="h-16 text-center font-mono text-3xl tracking-widest"
        />
        <div className="grid grid-cols-2 gap-3">
          <Button type="button" variant="outline" className="h-14 text-lg" disabled={ocupado} onClick={onCancelar}>
            <X className="mr-2 h-5 w-5" /> Voltar
          </Button>
          <Button
            type="button"
            className={destrutivo ? "h-14 bg-destructive text-lg text-destructive-foreground hover:bg-destructive/90" : "h-14 bg-success text-lg text-success-foreground hover:bg-success/90"}
            disabled={ocupado || !nsu}
            onClick={onConfirmar}
          >
            {ocupado ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Icone className="mr-2 h-5 w-5" />}
            {textoConfirmar}
          </Button>
        </div>
      </div>
      <TecladoNumerico
        disabled={ocupado}
        onTecla={(t) => definir(nsu + t)}
        onApagar={() => definir(nsu.slice(0, -1))}
        onLimpar={() => definir("")}
      />
    </div>
  );
}
