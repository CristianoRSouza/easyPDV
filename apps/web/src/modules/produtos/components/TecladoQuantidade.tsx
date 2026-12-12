"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { Check } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";
import { TecladoNumerico } from "@/shared/ui/TecladoNumerico";

interface TecladoQuantidadeProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  titulo: string;
  valorInicial: string;
  /** Quantidade: vazio vira 1 e aceita vírgula (produtos a peso). Comanda: só dígitos, vazio vale. */
  modo: "quantidade" | "comanda";
  onConfirmar: (valor: string) => void;
}

const VAZIO = { quantidade: "1", comanda: "" } as const;

/**
 * Porta do `QuantityKeypad.tsx`: toque ou teclado físico (dígitos, Backspace, Delete limpa,
 * vírgula/ponto decimal na quantidade, Enter confirma, Esc limpa e, vazio, fecha).
 */
export function TecladoQuantidade({ open, onOpenChange, titulo, valorInicial, modo, onConfirmar }: TecladoQuantidadeProps) {
  const [valor, setValor] = useState(valorInicial);
  // Primeiro dígito substitui o valor inicial (como o legado fazia com "1").
  const [substituir, setSubstituir] = useState(true);

  useEffect(() => {
    if (open) {
      setValor(valorInicial);
      setSubstituir(true);
    }
  }, [open, valorInicial]);

  const digitar = (t: string) => {
    setValor((v) => (substituir || v === "0" ? t : (v + t).slice(0, 9)));
    setSubstituir(false);
  };
  const decimal = () => {
    if (modo !== "quantidade") return;
    setValor((v) => (substituir ? "0," : v.includes(",") ? v : `${v},`));
    setSubstituir(false);
  };
  const apagar = () => {
    setSubstituir(false);
    setValor((v) => (v.length > 1 ? v.slice(0, -1) : VAZIO[modo]));
  };
  const limpar = () => {
    setSubstituir(true);
    setValor(VAZIO[modo]);
  };

  const confirmar = () => {
    onConfirmar(valor.replace(/,$/, ""));
    onOpenChange(false);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (/^[0-9]$/.test(e.key)) digitar(e.key);
    else if (e.key === "," || e.key === ".") decimal();
    else if (e.key === "Backspace") apagar();
    else if (e.key === "Delete") limpar();
    else if (e.key === "Enter") confirmar();
    else return;
    e.preventDefault();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-md border-border bg-card"
        onKeyDown={onKeyDown}
        onEscapeKeyDown={(e) => {
          if (valor !== VAZIO[modo]) {
            e.preventDefault();
            limpar();
          }
        }}
      >
        <DialogTitle className="font-heading text-xl">{titulo}</DialogTitle>
        <DialogDescription className="sr-only">Digite o valor e confirme com Enter.</DialogDescription>
        <div className="rounded-xl border border-primary/30 bg-background p-6 text-center">
          <div className="font-heading text-5xl font-bold" data-testid="visor-teclado">
            {valor || "—"}
          </div>
        </div>
        <TecladoNumerico onTecla={digitar} onApagar={apagar} onLimpar={limpar} />
        {modo === "quantidade" && (
          <Button type="button" variant="outline" className="h-11" onClick={decimal}>
            , (decimal)
          </Button>
        )}
        <Button type="button" className="h-14 text-lg font-semibold" onClick={confirmar}>
          <Check className="h-5 w-5" /> Confirmar
        </Button>
      </DialogContent>
    </Dialog>
  );
}
