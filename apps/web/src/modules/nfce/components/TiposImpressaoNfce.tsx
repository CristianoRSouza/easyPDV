"use client";

import { AlertTriangle, FileX, Loader2, Mail, Printer, Receipt, type LucideIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/shared/ui/primitives/alert";
import { Button } from "@/shared/ui/primitives/button";
import { cn } from "@/shared/ui/cn";
import type { TipoImpressaoForm } from "../lib/formulario";

const TIPOS: { tipo: TipoImpressaoForm; rotulo: string; atalho: string; icone: LucideIcon }[] = [
  { tipo: "completa", rotulo: "Completa", atalho: "F2", icone: Printer },
  { tipo: "resumida", rotulo: "Resumida", atalho: "F3", icone: Receipt },
  { tipo: "email", rotulo: "E-mail", atalho: "F4", icone: Mail },
  { tipo: "sem", rotulo: "Sem impressão", atalho: "F6", icone: FileX },
];

interface TiposImpressaoNfceProps {
  alertaCertificado?: string | null;
  emitindo?: boolean;
  onEmitir: (tipo: TipoImpressaoForm) => void;
  onConcluirSemNota: () => void;
}

/** Coluna esquerda: alerta do certificado e um botão por tipo de impressão (F2/F3/F4/F6 emitem). */
export function TiposImpressaoNfce({ alertaCertificado, emitindo, onEmitir, onConcluirSemNota }: TiposImpressaoNfceProps) {
  return (
    <div className="flex w-60 shrink-0 flex-col gap-3 border-r border-border bg-background/40 p-4">
      {alertaCertificado && (
        <Alert className="border-warning/50 bg-warning/10 p-3">
          <AlertTriangle className="h-4 w-4 text-warning" />
          <AlertDescription className="text-xs">
            <p className="mb-1 font-semibold text-warning">Certificado digital</p>
            <p className="whitespace-pre-line break-words text-muted-foreground">{alertaCertificado}</p>
          </AlertDescription>
        </Alert>
      )}
      <h3 className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Emitir com impressão</h3>
      {TIPOS.map(({ tipo, rotulo, atalho, icone: Icone }, i) => (
        <Button
          key={tipo}
          type="button"
          variant={i === 0 ? "default" : "outline"}
          className={cn("h-14 justify-start text-base", i === 0 && "shadow-md")}
          disabled={emitindo}
          onClick={() => onEmitir(tipo)}
        >
          {emitindo && i === 0 ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Icone className="mr-2 h-5 w-5" />}
          <span className="flex-1 text-left font-semibold">{rotulo}</span>
          <kbd className="rounded border border-border/60 bg-muted/40 px-1.5 py-0.5 text-[10px] font-bold">{atalho}</kbd>
        </Button>
      ))}
      <div className="flex-1" />
      <Button type="button" variant="ghost" className="h-12 text-muted-foreground hover:text-foreground" disabled={emitindo} onClick={onConcluirSemNota}>
        Concluir sem NFC-e
      </Button>
    </div>
  );
}
