import { TecladoNumerico } from "@/shared/ui/TecladoNumerico";
import { formatReais } from "@/shared/format";
import type { OpcaoPagamentoTEF } from "../../lib/opcoes";

interface Props {
  opcao: OpcaoPagamentoTEF | null;
  parcelas: string;
  valorReais: number;
  desabilitado?: boolean;
  onTecla: (t: string) => void;
  onApagar: () => void;
  onLimpar: () => void;
}

/** Passo 3 (só parcelado): número de parcelas, até 2 dígitos. */
export function StepParcelasTEF({ opcao, parcelas, valorReais, desabilitado, onTecla, onApagar, onLimpar }: Props) {
  const n = Number.parseInt(parcelas, 10) || 0;
  return (
    <div className="rounded-xl border border-border bg-background/40 p-4">
      <div className="mb-2 flex justify-center">
        <span className="rounded-lg border border-border bg-muted px-3 py-1.5 text-sm">
          <span className="text-xs text-muted-foreground">Opção: </span>
          <span className="font-semibold">{opcao === "3" ? "Parcelado Loja" : "Parcelado ADM"}</span>
        </span>
      </div>
      <h3 className="mb-2 text-center font-heading text-base font-semibold">Número de parcelas</h3>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col items-center justify-center">
          <div className="w-full rounded-xl border border-primary/30 bg-background p-3 text-center" data-testid="parcelas-tef">
            <span className="font-heading text-4xl font-bold">{parcelas || "0"}</span>
            <span className="ml-2 text-xl text-muted-foreground">x</span>
          </div>
          {n > 0 && (
            <div className="mt-2 w-full rounded-lg bg-muted px-3 py-2 text-center">
              <span className="block text-xs text-muted-foreground">Valor por parcela:</span>
              <span className="text-xl font-bold text-success">R$ {formatReais(valorReais / n)}</span>
            </div>
          )}
        </div>
        <TecladoNumerico disabled={desabilitado} onTecla={onTecla} onApagar={onApagar} onLimpar={onLimpar} />
      </div>
    </div>
  );
}
