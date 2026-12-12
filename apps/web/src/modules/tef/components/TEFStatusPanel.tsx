"use client";

import { AlertCircle, CheckCircle2, Loader2, RefreshCw, XCircle } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { cn } from "@/shared/ui/cn";
import type { PainelTEF } from "../hooks/use-pinpad-tef";

interface TEFStatusPanelProps {
  painel: PainelTEF;
  /** Mostra "Reconectar" quando o painel está em erro. */
  onReconectar?: () => void;
  reconectando?: boolean;
  className?: string;
}

const ESTILO = {
  aguardando: { caixa: "border-border bg-background/40", texto: "text-foreground/90", Icone: AlertCircle, icone: "text-muted-foreground" },
  processando: { caixa: "border-warning/30 bg-warning/10", texto: "text-warning", Icone: Loader2, icone: "text-warning animate-spin" },
  sucesso: { caixa: "border-success/30 bg-success/10", texto: "text-success", Icone: CheckCircle2, icone: "text-success" },
  erro: { caixa: "border-destructive/30 bg-destructive/10", texto: "text-destructive", Icone: XCircle, icone: "text-destructive" },
} as const;

/** Painel de mensagens do pinpad, igual nos 3 diálogos TEF (TEFAdminDialog.tsx:724-769). */
export function TEFStatusPanel({ painel, onReconectar, reconectando, className }: TEFStatusPanelProps) {
  const e = ESTILO[painel.estado];
  return (
    <div className={cn("min-h-[60px] rounded-xl border p-4 transition-colors", e.caixa, className)} data-testid="tef-status" data-estado={painel.estado}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <e.Icone className={cn("h-5 w-5 shrink-0", e.icone)} aria-hidden />
          <p className={cn("font-medium", e.texto)} role="status" aria-live="polite">
            {painel.mensagem}
          </p>
        </div>
        {painel.estado === "erro" && onReconectar && (
          <Button type="button" size="sm" variant="outline" onClick={onReconectar} disabled={reconectando} className="gap-2">
            <RefreshCw className={cn("h-4 w-4", reconectando && "animate-spin")} />
            Reconectar
          </Button>
        )}
      </div>
    </div>
  );
}
