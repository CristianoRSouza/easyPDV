"use client";

import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AlertTriangle, Calendar, Clock, FileCheck, Hash, Loader2, Mail, Printer, Receipt, Trash2, User } from "lucide-react";
import { formatReais } from "@/shared/format";
import { Alert, AlertDescription } from "@/shared/ui/primitives/alert";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";
import { Label } from "@/shared/ui/primitives/label";
import { Textarea } from "@/shared/ui/primitives/textarea";
import { cn } from "@/shared/ui/cn";
import type { DadosNfceEmitida } from "../api/nfce-api";
import { erroJustificativa, formatarChaveAcesso, JUSTIFICATIVA_MAX, JUSTIFICATIVA_MIN } from "../lib/formulario";

// CONTRATO INTERNO DO WEB-2.
export interface NFCeJaEmitidaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dados: DadosNfceEmitida | null;
  onImprimir: () => void | Promise<void>;
  /** Justificativa já validada (15..255). Devolve `true` se cancelou. */
  onCancelar: (justificativa: string) => Promise<boolean>;
}

function dataHora(iso?: string) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

/** A venda já tem NFC-e: mostra a nota e oferece imprimir, cancelar (justificativa) e e-mail. */
export function NFCeJaEmitidaDialog({ open, onOpenChange, dados, onImprimir, onCancelar }: NFCeJaEmitidaDialogProps) {
  const [justificativa, setJustificativa] = useState("");
  const [ocupado, setOcupado] = useState<"imprimir" | "cancelar" | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- limpa a justificativa a cada abertura
    if (open) setJustificativa("");
  }, [open]);

  const tamanho = justificativa.trim().length;
  const justificativaOk = erroJustificativa(justificativa) === null;

  const imprimir = async () => {
    setOcupado("imprimir");
    try {
      await onImprimir();
    } finally {
      setOcupado(null);
    }
  };

  const cancelar = async () => {
    const erro = erroJustificativa(justificativa);
    if (erro) {
      toast.error(erro);
      return;
    }
    setOcupado("cancelar");
    try {
      if (await onCancelar(justificativa.trim())) setJustificativa("");
    } finally {
      setOcupado(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !ocupado && onOpenChange(v)}>
      <DialogContent className="max-w-3xl gap-4 border-border bg-card">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-warning/30 bg-warning/15">
            <FileCheck className="h-6 w-6 text-warning" />
          </div>
          <div>
            <DialogTitle className="font-heading text-xl">NFC-e já emitida</DialogTitle>
            <DialogDescription>Esta venda já possui nota fiscal autorizada.</DialogDescription>
          </div>
        </div>

        {dados?.alerta_certificado && (
          <Alert className="border-warning/50 bg-warning/10">
            <AlertTriangle className="h-4 w-4 text-warning" />
            <AlertDescription className="whitespace-pre-line text-sm">{dados.alerta_certificado}</AlertDescription>
          </Alert>
        )}

        {dados && (
          <div className="grid gap-3 rounded-xl border border-border bg-background/40 p-4 md:grid-cols-2">
            <Info icone={<Receipt />} rotulo="Número NFC-e" valor={dados.numero_nfce ?? "—"} />
            <Info icone={<Hash />} rotulo="Modelo / série" valor={`${dados.modelo ?? "—"} / ${dados.serie ?? "—"}`} />
            <Info icone={<Calendar />} rotulo="Emissão" valor={dataHora(dados.datahora_emissao)} />
            <Info icone={<Clock />} rotulo="Há" valor={dados.tempo_desde_emissao ?? "—"} />
            <Info icone={<User />} rotulo="Destinatário" valor={dados.destinatario || "Consumidor"} />
            <Info icone={<Receipt />} rotulo="Total" valor={dados.total_nota !== undefined ? `R$ ${formatReais(dados.total_nota)}` : "—"} />
            {dados.chave_acesso && (
              <div className="md:col-span-2">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Chave de acesso</div>
                <div className="font-mono text-sm" data-testid="chave-acesso">{formatarChaveAcesso(dados.chave_acesso)}</div>
              </div>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="nfce-justificativa">Justificativa do cancelamento</Label>
          <Textarea
            id="nfce-justificativa"
            rows={3}
            maxLength={JUSTIFICATIVA_MAX}
            value={justificativa}
            onChange={(e) => setJustificativa(e.target.value)}
            placeholder={`Mínimo de ${JUSTIFICATIVA_MIN} caracteres`}
            disabled={!!ocupado}
          />
          <p className={cn("text-right text-xs", justificativaOk ? "text-muted-foreground" : "text-warning")} data-testid="contador-justificativa">
            {tamanho}/{JUSTIFICATIVA_MAX} {tamanho < JUSTIFICATIVA_MIN && `(faltam ${JUSTIFICATIVA_MIN - tamanho})`}
          </p>
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="outline" disabled={!!ocupado} onClick={() => toast.info("Envio por e-mail em desenvolvimento")}>
            <Mail className="h-4 w-4" /> E-mail
          </Button>
          <Button type="button" variant="destructive" disabled={!!ocupado || !justificativaOk} onClick={() => void cancelar()}>
            {ocupado === "cancelar" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            Cancelar NFC-e
          </Button>
          <Button type="button" disabled={!!ocupado} onClick={() => void imprimir()}>
            {ocupado === "imprimir" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
            Imprimir
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Info({ icone, rotulo, valor }: { icone: ReactNode; rotulo: string; valor: string }) {
  return (
    <div className="flex items-center gap-2 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:text-muted-foreground">
      {icone}
      <span className="text-xs text-muted-foreground">{rotulo}:</span>
      <span className="text-sm font-semibold">{valor}</span>
    </div>
  );
}
