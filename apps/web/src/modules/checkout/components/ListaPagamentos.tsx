"use client";

import { CreditCard, Loader2 } from "lucide-react";
import { PaymentCardRenderer } from "@/modules/pagamentos/components/PaymentCardRenderer";
import type { Pagamento } from "@/modules/pagamentos/lib/mapear-pagamento";
import { ScrollArea } from "@/shared/ui/primitives/scroll-area";

interface ListaPagamentosProps {
  pagamentos: Pagamento[];
  progresso: number;
  carregando: boolean;
  bloqueado: boolean;
  onEditar: (p: Pagamento) => void;
  onExcluir: (p: Pagamento) => void;
}

/** Coluna direita: progresso + pagamentos lançados. */
export function ListaPagamentos({ pagamentos, progresso, carregando, bloqueado, onEditar, onExcluir }: ListaPagamentosProps) {
  return (
    <section className="flex min-h-0 flex-col rounded-xl border border-border bg-card p-5" aria-label="Pagamentos adicionados">
      <h2 className="mb-4 font-heading text-lg font-semibold">Pagamentos adicionados</h2>
      <div className="mb-6 space-y-2">
        <div className="flex justify-between text-sm text-muted-foreground">
          <span>Progresso do pagamento</span>
          <span className="font-semibold">{progresso}%</span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={progresso} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-primary transition-all" style={{ width: `${progresso}%` }} />
        </div>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="p-1 pr-2">
          {carregando ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : pagamentos.length === 0 ? (
            <div className="py-12 text-center">
              <CreditCard className="mx-auto mb-4 h-12 w-12 text-muted-foreground/30" />
              <p className="font-medium text-muted-foreground">Nenhum pagamento adicionado</p>
              <p className="mt-2 text-sm text-muted-foreground">Use os atalhos F1–F4 ou clique nas formas</p>
            </div>
          ) : (
            <PaymentCardRenderer pagamentos={pagamentos} onEditar={bloqueado ? () => undefined : onEditar} onExcluir={bloqueado ? () => undefined : onExcluir} />
          )}
        </div>
      </ScrollArea>
    </section>
  );
}
