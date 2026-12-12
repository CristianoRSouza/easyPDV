"use client";

import { AlertCircle, Check, Info, X } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/primitives/alert-dialog";
import type { AlertaCredito } from "../hooks/use-liberacao-credito";

interface AlertaRestricaoCreditoProps {
  alerta: AlertaCredito | null;
  onCancelar: () => void;
  onLiberar: () => void;
}

/** "Restrição de crédito identificada": resumo, detalhamento e "Liberar mediante senha". */
export function AlertaRestricaoCredito({ alerta, onCancelar, onLiberar }: AlertaRestricaoCreditoProps) {
  return (
    <AlertDialog open={!!alerta} onOpenChange={(v) => !v && onCancelar()}>
      <AlertDialogContent className="max-w-2xl">
        <AlertDialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-warning/40 bg-warning/15">
              <AlertCircle className="h-6 w-6 text-warning" />
            </div>
            <div>
              <AlertDialogTitle className="font-heading">Atenção: restrição de crédito identificada</AlertDialogTitle>
              <p className="text-sm text-muted-foreground">Revise as informações abaixo antes de prosseguir.</p>
            </div>
          </div>
        </AlertDialogHeader>

        <AlertDialogDescription asChild>
          <div className="space-y-4 text-sm text-foreground">
            {!!alerta?.detalhes.length && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Resumo da situação</h4>
                <ol className="space-y-2">
                  {alerta.detalhes.map((d, i) => (
                    <li key={i} className="flex items-start gap-3 rounded-lg border border-border bg-background/40 p-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-warning/20 text-xs font-bold text-warning">{i + 1}</span>
                      <span>{d}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            <div className="flex gap-3 rounded-lg border border-info/30 bg-info/10 p-3">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" />
              <div>
                <h4 className="font-semibold">Detalhamento</h4>
                <p className="whitespace-pre-line text-muted-foreground">{alerta?.mensagem}</p>
              </div>
            </div>
            <div className="flex gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
              <p>
                <span className="font-semibold">Atenção:</span> ao confirmar, você assume a responsabilidade por esta transação mesmo com as restrições identificadas.
              </p>
            </div>
          </div>
        </AlertDialogDescription>

        <AlertDialogFooter>
          <AlertDialogCancel onClick={onCancelar}>
            <X className="h-4 w-4" /> Cancelar
          </AlertDialogCancel>
          <AlertDialogAction onClick={onLiberar}>
            <Check className="h-4 w-4" /> Liberar mediante senha
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
