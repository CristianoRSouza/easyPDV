"use client";

import { Check, FileText, Loader2, LogOut, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/shared/ui/primitives/button";
import { cn } from "@/shared/ui/cn";

interface RodapeCheckoutProps {
  podeConfirmar: boolean;
  finalizada: boolean;
  ocupado: boolean;
  verificandoNfce: boolean;
  onConfirmar: () => void;
  onConcluirSemNota: () => void;
}

/**
 * NFC-e, NF-e, Impressões e Confirmar venda. "Confirmar" e "Emite NFC-e" fazem o mesmo caminho
 * (finalizar → NFC-e). Depois de finalizada, aparece "Concluir sem NFC-e".
 */
export function RodapeCheckout({ podeConfirmar, finalizada, ocupado, verificandoNfce, onConfirmar, onConcluirSemNota }: RodapeCheckoutProps) {
  const desab = !podeConfirmar || ocupado;
  const emDesenvolvimento = (t: string) => () => toast.info(`${t} em desenvolvimento`);
  return (
    <footer className="border-t border-border bg-background/95 p-4 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1800px] items-center justify-between gap-6 px-6">
        <div className="flex gap-3">
          <Button variant="outline" size="lg" className="h-14 px-6 text-base font-semibold" disabled={desab} onClick={onConfirmar}>
            {verificandoNfce ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <FileText className="mr-2 h-5 w-5" />}
            {verificandoNfce ? "Verificando..." : "Emite NFC-e"}
          </Button>
          <Button variant="outline" size="lg" className="h-14 px-6 text-base font-semibold" disabled={desab || finalizada} onClick={emDesenvolvimento("NF-e")}>
            <FileText className="mr-2 h-5 w-5" /> Emite NF-e
          </Button>
          <Button variant="outline" size="lg" className="h-14 px-6 text-base font-semibold" disabled={desab} onClick={emDesenvolvimento("Impressões")}>
            <Printer className="mr-2 h-5 w-5" /> Impressões
          </Button>
          {finalizada && (
            <Button variant="outline" size="lg" className="h-14 px-6 text-base font-semibold" disabled={ocupado} onClick={onConcluirSemNota}>
              <LogOut className="mr-2 h-5 w-5" /> Concluir sem NFC-e
            </Button>
          )}
        </div>
        <Button
          size="lg"
          className={cn("h-14 bg-success px-16 text-xl font-bold text-success-foreground shadow-lg hover:bg-success/90", !desab && "animate-pulse")}
          disabled={desab}
          onClick={onConfirmar}
        >
          {ocupado && !verificandoNfce ? <Loader2 className="mr-3 h-6 w-6 animate-spin" /> : <Check className="mr-3 h-6 w-6" strokeWidth={3} />}
          {finalizada ? "Emitir NFC-e" : "Confirmar venda"} {!desab && "(Enter)"}
        </Button>
      </div>
    </footer>
  );
}
