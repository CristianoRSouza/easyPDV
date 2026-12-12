"use client";

import { ArrowRight, X } from "lucide-react";
import { PainelValor } from "@/modules/pagamentos/components/PainelValor";
import { trocoNaoPermitido } from "@/modules/pagamentos/lib/centavos";
import { Button } from "@/shared/ui/primitives/button";
import type { ParcelamentoForm } from "../hooks/use-parcelamento-form";

interface StepValorProps {
  form: ParcelamentoForm;
  restanteCentavos: number;
  permitirTroco?: string;
  onCancelar: () => void;
}

/** Passo 1: valor do lançamento (centavos, toque ou teclado). Enter avança. */
export function StepValor({ form, restanteCentavos, permitirTroco, onCancelar }: StepValorProps) {
  const { valor } = form;
  const bloqueado = valor.centavos <= 0 || trocoNaoPermitido(valor.centavos, restanteCentavos, permitirTroco);
  return (
    <div className="space-y-4">
      <PainelValor
        valorCentavos={valor.centavos}
        destacar={!valor.tocado}
        restanteCentavos={restanteCentavos}
        permitirTroco={permitirTroco}
        onTecla={valor.digitar}
        onApagar={valor.apagar}
        onLimpar={valor.limpar}
      />
      <div className="grid grid-cols-2 gap-3">
        <Button type="button" variant="outline" className="h-12 text-base" onClick={onCancelar}>
          <X className="h-5 w-5" /> Cancela
        </Button>
        <Button type="button" className="h-12 text-base" disabled={bloqueado} onClick={() => form.setPasso(2)}>
          <ArrowRight className="h-5 w-5" /> Próximo
        </Button>
      </div>
    </div>
  );
}
