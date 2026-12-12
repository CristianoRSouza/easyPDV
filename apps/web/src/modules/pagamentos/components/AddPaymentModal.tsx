"use client";

import type { KeyboardEvent } from "react";
import { Banknote, Check, Loader2, X, type LucideIcon } from "lucide-react";
import { formatCentavos } from "@/shared/format";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";
import { useValorCentavos } from "../hooks/use-valor-centavos";
import { trocoNaoPermitido } from "../lib/centavos";
import { PainelValor, ResumoValor } from "./PainelValor";

export interface AddPaymentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  titulo: string;
  icone?: LucideIcon;
  /** Pré-preenchido com o restante. */
  valorInicialCentavos: number;
  restanteCentavos: number;
  permitirTroco?: string;
  processando?: boolean;
  onConfirmar: (valorCentavos: number) => void | Promise<void>;
}

/** Valor em centavos com prévia de pendente/troco (dinheiro e formas simples). Enter confirma, Esc fecha. */
export function AddPaymentModal({ open, onOpenChange, titulo, icone: Icone = Banknote, valorInicialCentavos, restanteCentavos, permitirTroco = "S", processando, onConfirmar }: AddPaymentModalProps) {
  const valor = useValorCentavos(valorInicialCentavos, open);
  const bloqueado = valor.centavos <= 0 || trocoNaoPermitido(valor.centavos, restanteCentavos, permitirTroco);

  const confirmar = () => {
    if (bloqueado || processando) return;
    void onConfirmar(valor.centavos);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (processando) return;
    if (valor.tratarTecla(e)) return;
    if (e.key === "Enter") {
      e.preventDefault();
      confirmar();
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !processando && onOpenChange(v)}>
      <DialogContent className="max-w-3xl gap-0 overflow-hidden border-border bg-card p-0" onKeyDown={onKeyDown}>
        <div className="flex items-start justify-between border-b border-border bg-gradient-to-r from-primary/10 to-transparent px-6 pb-4 pt-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/15">
              <Icone className="h-6 w-6 text-primary" />
            </div>
            <div>
              <DialogTitle className="font-heading text-xl">{titulo}</DialogTitle>
              <DialogDescription>Informe o valor recebido</DialogDescription>
            </div>
          </div>
          <div className="pr-6 text-right">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Valor a receber</div>
            <div className="font-heading text-3xl font-bold text-warning">R$ {formatCentavos(restanteCentavos)}</div>
          </div>
        </div>
        <div className="space-y-4 p-6">
          <ResumoValor valorCentavos={valor.centavos} restanteCentavos={restanteCentavos} rotuloValor="Valor recebido" />
          <PainelValor
            valorCentavos={valor.centavos}
            destacar={!valor.tocado}
            restanteCentavos={restanteCentavos}
            permitirTroco={permitirTroco}
            onTecla={valor.digitar}
            onApagar={valor.apagar}
            onLimpar={valor.limpar}
            disabled={processando}
          />
          <div className="grid grid-cols-2 gap-3">
            <Button type="button" variant="outline" className="h-14 text-lg" disabled={processando} onClick={() => onOpenChange(false)}>
              <X className="mr-2 h-5 w-5" /> Cancela
            </Button>
            <Button type="button" className="h-14 bg-success text-lg text-success-foreground hover:bg-success/90" disabled={bloqueado || processando} onClick={confirmar}>
              {processando ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Check className="mr-2 h-5 w-5" />}
              Confirma
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
