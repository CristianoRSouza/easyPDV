"use client";

import { PainelValor, ResumoValor } from "@/modules/pagamentos/components/PainelValor";
import { trocoNaoPermitido } from "@/modules/pagamentos/lib/centavos";
import { NavegacaoPasso } from "./DeliveryStepper";

interface StepValorProps {
  valorCentavos: number;
  tocado: boolean;
  restanteCentavos: number;
  permitirTroco: string;
  onTecla: (t: string) => void;
  onApagar: () => void;
  onLimpar: () => void;
  onAvancar: () => void;
}

/** Passo 1: valor do pagamento (teclado físico tratado pelo diálogo). */
export function StepValor({ valorCentavos, tocado, restanteCentavos, permitirTroco, onTecla, onApagar, onLimpar, onAvancar }: StepValorProps) {
  const bloqueado = valorCentavos <= 0 || trocoNaoPermitido(valorCentavos, restanteCentavos, permitirTroco);
  return (
    <div className="space-y-4">
      <ResumoValor valorCentavos={valorCentavos} restanteCentavos={restanteCentavos} rotuloValor="Valor entrega" />
      <PainelValor
        valorCentavos={valorCentavos}
        destacar={!tocado}
        restanteCentavos={restanteCentavos}
        permitirTroco={permitirTroco}
        onTecla={onTecla}
        onApagar={onApagar}
        onLimpar={onLimpar}
        rotulo="Valor do delivery"
      />
      <NavegacaoPasso onAvancar={onAvancar} desabilitarAvancar={bloqueado} />
    </div>
  );
}
