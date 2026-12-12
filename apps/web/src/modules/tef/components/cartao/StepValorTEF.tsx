import { AlertCircle, Check, X } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { TecladoNumerico } from "@/shared/ui/TecladoNumerico";
import { formatCentavos } from "@/shared/format";
import { cn } from "@/shared/ui/cn";

interface Props {
  valorCentavos: number;
  trocoNaoPermitido: boolean;
  onTecla: (t: string) => void;
  onApagar: () => void;
  onLimpar: () => void;
  onCancelar: () => void;
  onConfirmar: () => void;
}

/** Passo 1: valor do pagamento em centavos (toque ou teclado físico). */
export function StepValorTEF({ valorCentavos, trocoNaoPermitido, onTecla, onApagar, onLimpar, onCancelar, onConfirmar }: Props) {
  return (
    <div className="grid gap-6 rounded-xl border border-border bg-background/40 p-6 md:grid-cols-2">
      <div className="flex flex-col items-center justify-center">
        <span className="mb-3 text-sm font-medium text-muted-foreground">Valor do pagamento</span>
        <div
          className={cn("w-full rounded-xl border border-primary/30 bg-background p-4 text-center shadow-inner", trocoNaoPermitido && "border-destructive ring-2 ring-destructive")}
          aria-live="polite"
          data-testid="valor-tef"
        >
          <span className="text-2xl font-medium text-muted-foreground">R$ </span>
          <span className={cn("font-heading text-5xl font-bold tracking-tight", trocoNaoPermitido && "text-destructive")}>{formatCentavos(valorCentavos)}</span>
        </div>
        {trocoNaoPermitido && (
          <div className="mt-2 flex items-center gap-2 text-destructive">
            <AlertCircle className="h-4 w-4" />
            <span className="text-sm font-medium">Troco não permitido</span>
          </div>
        )}
        <div className="mt-6 grid w-full grid-cols-2 gap-3">
          <Button type="button" variant="outline" className="h-14 text-lg" onClick={onCancelar}>
            <X className="mr-2 h-5 w-5" /> Cancela
          </Button>
          <Button
            type="button"
            className="glow-success h-14 bg-success text-lg text-success-foreground hover:bg-success/90"
            disabled={valorCentavos <= 0 || trocoNaoPermitido}
            onClick={onConfirmar}
          >
            <Check className="mr-2 h-5 w-5" /> Confirma
          </Button>
        </div>
      </div>
      <TecladoNumerico duploZero onTecla={onTecla} onApagar={onApagar} onLimpar={onLimpar} />
    </div>
  );
}
