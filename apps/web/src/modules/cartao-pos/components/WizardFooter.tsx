"use client";

import { ArrowLeft, ArrowRight, Check, Loader2, X } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";

interface WizardFooterProps {
  primeiro: boolean;
  ultimo: boolean;
  processando?: boolean;
  podeConfirmar: boolean;
  onCancelar: () => void;
  onVoltar: () => void;
  onAvancar: () => void;
}

/** Rodapé do wizard: Cancela / Voltar / Próximo ou Confirma. */
export function WizardFooter({ primeiro, ultimo, processando, podeConfirmar, onCancelar, onVoltar, onAvancar }: WizardFooterProps) {
  return (
    <div className="flex gap-3 border-t border-border px-6 py-4">
      <Button type="button" variant="outline" className="h-12 flex-1" onClick={onCancelar} disabled={processando}>
        <X className="h-5 w-5" /> Cancela
      </Button>
      {!primeiro && (
        <Button type="button" variant="outline" className="h-12 flex-1" onClick={onVoltar} disabled={processando}>
          <ArrowLeft className="h-5 w-5" /> Voltar
        </Button>
      )}
      {ultimo ? (
        <Button
          type="button"
          className="h-12 flex-1 bg-success text-success-foreground hover:bg-success/90"
          onClick={onAvancar}
          disabled={processando || !podeConfirmar}
        >
          {processando ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />} Confirma
        </Button>
      ) : (
        <Button type="button" className="h-12 flex-1" onClick={onAvancar} disabled={processando}>
          Próximo <ArrowRight className="h-5 w-5" />
        </Button>
      )}
    </div>
  );
}
