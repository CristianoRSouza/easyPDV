import { Calendar, Check, CreditCard, Wallet } from "lucide-react";
import { cn } from "@/shared/ui/cn";

const PASSOS = [
  { id: 1, label: "Valor", icon: Wallet },
  { id: 2, label: "Opção", icon: CreditCard },
  { id: 3, label: "Parcelas", icon: Calendar },
];

export function StepperTEF({ passo, total }: { passo: number; total: number }) {
  return (
    <div className="flex items-center justify-center gap-2" aria-label={`Passo ${passo} de ${total}`}>
      {PASSOS.slice(0, total).map((p, i) => (
        <div key={p.id} className="flex items-center">
          <div
            className={cn(
              "flex h-10 w-10 items-center justify-center rounded-full border transition-all",
              passo === p.id
                ? "scale-110 border-primary bg-primary text-primary-foreground shadow-lg"
                : passo > p.id
                  ? "border-success bg-success text-success-foreground"
                  : "border-border bg-muted text-muted-foreground",
            )}
            title={p.label}
          >
            {passo > p.id ? <Check className="h-5 w-5" /> : <p.icon className="h-5 w-5" />}
          </div>
          {i < total - 1 && <div className={cn("mx-2 h-1 w-12 rounded-full", passo > p.id ? "bg-success" : "bg-muted")} />}
        </div>
      ))}
    </div>
  );
}
