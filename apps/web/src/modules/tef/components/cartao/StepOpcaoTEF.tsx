import { Check } from "lucide-react";
import { cn } from "@/shared/ui/cn";
import { OPCOES_PAGAMENTO_TEF, type OpcaoPagamentoTEF } from "../../lib/opcoes";

interface Props {
  opcao: OpcaoPagamentoTEF | null;
  desabilitado?: boolean;
  onSelecionar: (o: OpcaoPagamentoTEF) => void;
}

/** Passo 2: débito, crédito, parcelado loja, parcelado ADM (atalhos 1–4 e setas). */
export function StepOpcaoTEF({ opcao, desabilitado, onSelecionar }: Props) {
  return (
    <div className="rounded-xl border border-border bg-background/40 p-5">
      <div className="mb-4 text-center">
        <h3 className="font-heading text-lg font-semibold">Selecione uma opção</h3>
        <p className="text-sm text-muted-foreground">Escolha a forma de pagamento</p>
      </div>
      <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Opção de pagamento">
        {OPCOES_PAGAMENTO_TEF.map((o, i) => {
          const sel = opcao === o.id;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={sel}
              disabled={desabilitado}
              onClick={() => onSelecionar(o.id)}
              className={cn(
                "relative flex items-center gap-3 rounded-xl border p-4 text-left transition-all disabled:opacity-60",
                sel ? "scale-[1.02] border-primary bg-primary/15 shadow-lg" : "border-border bg-card/60 hover:border-primary/40 hover:bg-primary/10",
              )}
            >
              <div className={cn("rounded-lg p-2", sel ? "bg-primary text-primary-foreground" : "bg-muted text-foreground")}>
                <o.icon className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <div className={cn("font-semibold", sel && "text-primary")}>
                  {i + 1}. {o.label}
                </div>
                <div className="text-xs text-muted-foreground">{o.descricao}</div>
              </div>
              {sel && <Check className="absolute right-2 top-2 h-5 w-5 text-success" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
