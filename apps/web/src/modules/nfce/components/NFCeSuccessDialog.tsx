"use client";

import type { KeyboardEvent } from "react";
import { CheckCircle2, Loader2, Printer } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";
import type { NfceEmitida } from "../api/nfce-api";

// CONTRATO INTERNO DO WEB-2.
export interface NFCeSuccessDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dados: NfceEmitida | null;
  imprimindo?: boolean;
  onImprimir: () => void | Promise<void>;
}

/** NFC-e emitida sem impressão: confirma e oferece imprimir (Enter). */
export function NFCeSuccessDialog({ open, onOpenChange, dados, imprimindo, onImprimir }: NFCeSuccessDialogProps) {
  const onKeyDown = (e: KeyboardEvent) => {
    // Em botão o Enter já vira clique.
    if (e.key === "Enter" && !imprimindo && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      void onImprimir();
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !imprimindo && onOpenChange(v)}>
      <DialogContent className="max-w-md gap-5 border-border bg-card text-center" onKeyDown={onKeyDown}>
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-success/40 bg-success/15">
          <CheckCircle2 className="h-9 w-9 text-success" />
        </div>
        <div className="space-y-1">
          <DialogTitle className="font-heading text-2xl">NFC-e emitida</DialogTitle>
          <DialogDescription>{dados?.msg || "A nota fiscal foi emitida com sucesso."}</DialogDescription>
          {dados?.numero_nfe && <p className="text-sm text-muted-foreground">Número: {dados.numero_nfe}</p>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Button type="button" variant="outline" className="h-12" disabled={imprimindo} onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
          <Button type="button" className="h-12" disabled={imprimindo} onClick={() => void onImprimir()} autoFocus>
            {imprimindo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
            Imprimir (Enter)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
