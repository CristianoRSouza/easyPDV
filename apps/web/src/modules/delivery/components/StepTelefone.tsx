"use client";

import { useEffect, useRef } from "react";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { TecladoNumerico } from "@/shared/ui/TecladoNumerico";
import { somenteDigitos } from "../lib/delivery";
import { NavegacaoPasso } from "./DeliveryStepper";

interface StepTelefoneProps {
  telefone: string;
  onTelefone: (v: string) => void;
  buscando: boolean;
  onBuscar: () => void;
  onVoltar: () => void;
}

/** Passo 2: telefone (com DDD) e busca do cliente. Enter busca. */
export function StepTelefone({ telefone, onTelefone, buscando, onBuscar, onVoltar }: StepTelefoneProps) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  const digitos = somenteDigitos(telefone);
  const focar = () => ref.current?.focus();

  return (
    <div className="space-y-4">
      <div className="text-center">
        <h3 className="font-heading text-lg font-semibold">Telefone do cliente</h3>
        <p className="text-sm text-muted-foreground">Digite o telefone com DDD para buscar o cadastro</p>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="delivery-telefone">Telefone</Label>
          <Input
            id="delivery-telefone"
            ref={ref}
            inputMode="tel"
            value={telefone}
            placeholder="(00) 00000-0000"
            className="h-14 text-center font-heading text-2xl"
            onChange={(e) => onTelefone(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onBuscar();
              }
            }}
          />
        </div>
        <TecladoNumerico
          onTecla={(t) => {
            onTelefone(digitos + t);
            focar();
          }}
          onApagar={() => {
            onTelefone(digitos.slice(0, -1));
            focar();
          }}
          onLimpar={() => {
            onTelefone("");
            focar();
          }}
          disabled={buscando}
        />
      </div>
      <NavegacaoPasso onVoltar={onVoltar} onAvancar={onBuscar} carregando={buscando} rotuloAvancar="Buscar cliente" />
    </div>
  );
}
