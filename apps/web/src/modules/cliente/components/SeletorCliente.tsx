"use client";

import { Search, User } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";

interface SeletorClienteProps {
  cliente: { codigo: string; nome: string } | null | undefined;
  onBuscar: () => void;
  /** Cliente escolhido antes de existir venda (aplicado quando a venda abre). */
  pendente?: boolean;
}

/** Porta do `CustomerSelector.tsx`: "código - nome" do cliente da venda + botão F9. */
export function SeletorCliente({ cliente, onBuscar, pendente }: SeletorClienteProps) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card/60 p-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15">
        <User className="h-5 w-5 text-primary" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Cliente{pendente ? " (aplicado ao abrir a venda)" : ""}</p>
        {cliente ? (
          <p className="truncate font-heading text-base font-bold" data-testid="cliente-venda">
            {cliente.codigo} - {cliente.nome}
          </p>
        ) : (
          <p className="text-base font-semibold text-muted-foreground">Nenhum selecionado</p>
        )}
      </div>
      <Button size="sm" className="h-10 gap-2" onClick={onBuscar}>
        <Search className="h-4 w-4" />
        <span className="hidden sm:inline">Buscar</span>
        <kbd className="rounded border border-primary-foreground/20 bg-primary-foreground/10 px-1.5 font-mono text-[10px]">F9</kbd>
      </Button>
    </div>
  );
}
