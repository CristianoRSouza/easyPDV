"use client";

import { ArrowLeft, CheckCircle2, Search, User } from "lucide-react";
import type { ResumoPagamentos } from "@/modules/pagamentos/lib/centavos";
import { formatCentavos } from "@/shared/format";
import { Button } from "@/shared/ui/primitives/button";
import { cn } from "@/shared/ui/cn";

interface PainelResumoVendaProps {
  cliente: { codigo: string; nome: string } | null;
  resumo: ResumoPagamentos;
  podeVoltar: boolean;
  onVoltar: () => void;
  onBuscarCliente?: () => void;
}

/** Coluna central: cliente, total, pago e falta/troco/completo. */
export function PainelResumoVenda({ cliente, resumo, podeVoltar, onVoltar, onBuscarCliente }: PainelResumoVendaProps) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6" aria-label="Resumo da venda">
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-base font-semibold">Informações</h2>
        <Button variant="ghost" size="sm" className="h-8 px-3 hover:bg-destructive/10 hover:text-destructive" onClick={onVoltar} disabled={!podeVoltar} title="Voltar para a venda (Esc)">
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Voltar
        </Button>
      </div>

      <div className="relative rounded-lg border border-primary/30 bg-primary/5 p-4">
        {cliente ? (
          <>
            {onBuscarCliente && (
              <Button variant="ghost" size="icon" className="absolute right-2 top-2 h-7 w-7 hover:bg-primary/10 hover:text-primary" aria-label="Buscar outro cliente (F9)" onClick={onBuscarCliente}>
                <Search className="h-3.5 w-3.5" />
              </Button>
            )}
            <div className="flex items-center gap-3 pr-8">
              <div className="rounded-full bg-primary/10 p-2.5">
                <User className="h-5 w-5 text-primary" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Cliente</p>
                  <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">{cliente.codigo}</span>
                </div>
                <p className="mt-1 truncate text-base font-semibold" data-testid="cliente-checkout">
                  {cliente.nome}
                </p>
              </div>
            </div>
          </>
        ) : (
          <Button variant="outline" className="h-12 w-full" onClick={onBuscarCliente} disabled={!onBuscarCliente}>
            <Search className="mr-2 h-5 w-5" /> Buscar cliente
          </Button>
        )}
      </div>

      <Linha rotulo="Total da venda" valor={resumo.totalCentavos} classe="border-2 border-primary/40 bg-primary/10 text-primary" grande testId="total-venda" />
      <Linha rotulo="Total pago" valor={resumo.pagoCentavos} classe="border border-success/50 bg-success/10 text-success" testId="total-pago" />
      {resumo.restanteCentavos > 0 ? (
        <Linha rotulo="Falta receber" valor={resumo.restanteCentavos} classe="border-2 border-warning/50 bg-warning/10 text-warning" testId="falta-receber" />
      ) : resumo.trocoCentavos > 0 ? (
        <Linha rotulo="Troco" valor={resumo.trocoCentavos} classe="border-2 border-destructive/50 bg-destructive/10 text-destructive" testId="troco" />
      ) : (
        <div className="flex items-center justify-between rounded-lg border-2 border-success/50 bg-success/10 p-4 text-success">
          <span className="flex items-center gap-2 font-bold">
            <CheckCircle2 className="h-5 w-5" /> Pagamento completo
          </span>
        </div>
      )}
    </section>
  );
}

function Linha({ rotulo, valor, classe, grande, testId }: { rotulo: string; valor: number; classe: string; grande?: boolean; testId: string }) {
  return (
    <div className={cn("flex items-center justify-between gap-4 rounded-lg p-4", classe)}>
      <span className={cn("min-w-0 font-semibold", grande ? "text-lg" : "text-base")}>{rotulo}</span>
      {/* nowrap: em coluna estreita o "R$" caía numa linha e o valor na outra. */}
      <span className={cn("shrink-0 whitespace-nowrap font-heading font-black tabular-nums", grande ? "text-2xl xl:text-3xl" : "text-2xl")} data-testid={testId}>
        R$ {formatCentavos(valor)}
      </span>
    </div>
  );
}
