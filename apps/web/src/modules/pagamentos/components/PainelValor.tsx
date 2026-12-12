"use client";

import { AlertCircle } from "lucide-react";
import { formatCentavos } from "@/shared/format";
import { cn } from "@/shared/ui/cn";
import { TecladoNumerico } from "@/shared/ui/TecladoNumerico";
import { previaValor, trocoNaoPermitido } from "../lib/centavos";

interface ResumoValorProps {
  valorCentavos: number;
  restanteCentavos: number;
  rotuloValor?: string;
}

/** Faixa "Valor / Pendente / Troco" dos diálogos de valor. */
export function ResumoValor({ valorCentavos, restanteCentavos, rotuloValor = "Valor" }: ResumoValorProps) {
  const { pendenteCentavos, trocoCentavos } = previaValor(valorCentavos, restanteCentavos);
  return (
    <div className="grid grid-cols-3 gap-3 rounded-xl border border-border bg-background/40 p-3 text-center">
      <Celula rotulo={rotuloValor} valor={formatCentavos(valorCentavos)} />
      <Celula rotulo="Pendente" valor={formatCentavos(pendenteCentavos)} classe={pendenteCentavos > 0 ? "text-warning" : "text-success"} testId="valor-pendente" />
      <Celula rotulo="Troco" valor={formatCentavos(trocoCentavos)} classe={trocoCentavos > 0 ? "text-success" : undefined} testId="valor-troco" />
    </div>
  );
}

function Celula({ rotulo, valor, classe, testId }: { rotulo: string; valor: string; classe?: string; testId?: string }) {
  return (
    <div className="space-y-1">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{rotulo}</div>
      <div className={cn("font-heading text-lg font-semibold", classe)} data-testid={testId}>
        {valor}
      </div>
    </div>
  );
}

interface PainelValorProps {
  valorCentavos: number;
  /** Destaca o campo enquanto o valor pré-preenchido não foi alterado. */
  destacar?: boolean;
  restanteCentavos: number;
  permitirTroco?: string;
  onTecla: (t: string) => void;
  onApagar: () => void;
  onLimpar: () => void;
  disabled?: boolean;
  rotulo?: string;
}

/** Visor do valor (R$) + teclado de toque com "00". */
export function PainelValor({ valorCentavos, destacar, restanteCentavos, permitirTroco, onTecla, onApagar, onLimpar, disabled, rotulo = "Valor do pagamento" }: PainelValorProps) {
  const bloqueado = trocoNaoPermitido(valorCentavos, restanteCentavos, permitirTroco);
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="flex flex-col items-center justify-center">
        <span className="mb-3 text-sm font-medium text-muted-foreground">{rotulo}</span>
        <div
          className={cn(
            "w-full rounded-xl border bg-background p-4 text-center shadow-inner transition-shadow",
            destacar ? "border-primary/60 ring-2 ring-primary/30" : "border-border",
            bloqueado && "border-destructive ring-2 ring-destructive/40",
          )}
          aria-live="polite"
          data-testid="visor-valor"
        >
          <span className="text-2xl font-medium text-muted-foreground">R$ </span>
          <span className={cn("font-heading text-5xl font-bold tracking-tight", bloqueado && "text-destructive")}>{formatCentavos(valorCentavos)}</span>
        </div>
        {bloqueado && (
          <p className="mt-2 flex items-center gap-2 text-sm font-medium text-destructive" role="alert">
            <AlertCircle className="h-4 w-4" /> Troco não permitido
          </p>
        )}
      </div>
      <TecladoNumerico duploZero onTecla={onTecla} onApagar={onApagar} onLimpar={onLimpar} disabled={disabled} />
    </div>
  );
}
