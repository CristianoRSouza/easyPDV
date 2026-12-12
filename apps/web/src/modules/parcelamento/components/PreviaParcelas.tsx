"use client";

import { Info } from "lucide-react";
import { formatCentavos } from "@/shared/format";
import type { PreviaParcelas as Previa } from "../lib/prazo-datas";

/** Quadro "Preview das parcelas" dos passos 2 e 3. */
export function PreviaParcelas({ previa, ativarEntrada }: { previa: Previa; ativarEntrada: boolean }) {
  return (
    <div className="space-y-2 rounded-xl border border-border bg-background/40 p-4" data-testid="previa-parcelas">
      <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
        <Info className="h-4 w-4 text-primary" /> Preview das parcelas
      </div>
      {ativarEntrada ? (
        <div className="space-y-1 text-sm">
          <Linha rotulo="Entrada" valor={`1x de R$ ${formatCentavos(previa.valorEntradaCentavos)}`} />
          <Linha rotulo="Demais" valor={`${previa.qtdeDemais}x de R$ ${formatCentavos(previa.valorParcelaCentavos)}`} />
          <div className="border-t border-border pt-1">
            <Linha rotulo="Total" valor={`${previa.qtdeTotal}x = R$ ${formatCentavos(previa.totalCentavos)}`} forte />
          </div>
        </div>
      ) : (
        <Linha rotulo="Parcelas" valor={`${previa.qtdeDemais}x de R$ ${formatCentavos(previa.valorParcelaCentavos)}`} forte />
      )}
    </div>
  );
}

function Linha({ rotulo, valor, forte }: { rotulo: string; valor: string; forte?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{rotulo}:</span>
      <span className={forte ? "font-heading font-bold text-primary" : "font-semibold"}>{valor}</span>
    </div>
  );
}
