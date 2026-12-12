"use client";

import { Clock, Printer, PowerOff, Table2, XOctagon, type LucideIcon } from "lucide-react";
import { cn } from "@/shared/ui/cn";

export type OpcaoAdminTEF = "reimpressao" | "cancelamento" | "carga_tabelas" | "desativacao" | "pendentes";

export const OPCOES_ADMIN_TEF: ReadonlyArray<{ id: OpcaoAdminTEF; label: string; descricao: string; icon: LucideIcon }> = [
  { id: "reimpressao", label: "Reimpressão de Comprovante TEF", descricao: "Reimprimir comprovante de transação", icon: Printer },
  { id: "cancelamento", label: "Cancelamento de Transação TEF", descricao: "Cancelar uma transação TEF", icon: XOctagon },
  { id: "carga_tabelas", label: "Carga de Tabelas (Inicializa)", descricao: "Carregar tabelas do TEF", icon: Table2 },
  { id: "desativacao", label: "Desativação", descricao: "Desativar terminal TEF", icon: PowerOff },
  { id: "pendentes", label: "Consultar Transações Pendentes", descricao: "Ver transações pendentes", icon: Clock },
];

interface Props {
  focada: number;
  desabilitado?: boolean;
  onFocar: (i: number) => void;
  onEscolher: (id: OpcaoAdminTEF) => void;
}

/** Menu do Administrativo TEF (setas + Enter, como o legado; TEFAdminDialog.tsx:771-808). */
export function TEFAdminMenu({ focada, desabilitado, onFocar, onEscolher }: Props) {
  return (
    <div className="space-y-2" role="menu" aria-label="Opções do administrativo TEF">
      {OPCOES_ADMIN_TEF.map((o, i) => (
        <button
          key={o.id}
          type="button"
          role="menuitem"
          disabled={desabilitado}
          onMouseEnter={() => onFocar(i)}
          onClick={() => onEscolher(o.id)}
          data-focada={focada === i}
          className={cn(
            "flex w-full items-center gap-4 rounded-xl border p-4 text-left transition-all disabled:opacity-60",
            focada === i ? "border-primary bg-primary/15 shadow-lg" : "border-border bg-card/60 hover:border-primary/40 hover:bg-primary/10",
          )}
        >
          <div className={cn("rounded-lg p-2", focada === i ? "bg-primary text-primary-foreground" : "bg-muted")}>
            <o.icon className="h-5 w-5" />
          </div>
          <div>
            <div className="font-semibold">{o.label}</div>
            <div className="text-xs text-muted-foreground">{o.descricao}</div>
          </div>
        </button>
      ))}
    </div>
  );
}
