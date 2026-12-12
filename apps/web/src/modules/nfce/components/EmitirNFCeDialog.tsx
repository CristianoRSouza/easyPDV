"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { FileText, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";
import type { DadosFormularioNfce } from "../api/nfce-api";
import { useFormularioNfce } from "../hooks/use-formulario-nfce";
import { ATALHO_TIPO_IMPRESSAO, erroFormulario, montarDadosFormulario, type TipoImpressaoForm } from "../lib/formulario";
import { DestinatarioNfce } from "./DestinatarioNfce";
import { EnderecoEntregaNfce } from "./EnderecoEntregaNfce";
import { TiposImpressaoNfce } from "./TiposImpressaoNfce";

// CONTRATO INTERNO DO WEB-2 (Checkout → NFC-e).
export interface EmitirNFCeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `alerta_certificado` do `/nfce/verificar` (certificado perto de vencer). */
  alertaCertificado?: string | null;
  emitindo?: boolean;
  /** Só os campos preenchidos (documento e CEP só dígitos; "sem" → "nenhuma"). */
  onEmitir: (dados: DadosFormularioNfce) => void | Promise<void>;
  /** "Concluir sem NFC-e": a venda já está finalizada. */
  onConcluirSemNota: () => void;
}

/**
 * Emissão de NFC-e (porta do `EmitirNFCeDialog` legado): destinatário com teclado de toque,
 * e-mail, endereço de entrega e tipo de impressão. F2 completa, F3 resumida, F4 e-mail, F6 sem
 * impressão; Enter emite com "Completa".
 */
export function EmitirNFCeDialog({ open, onOpenChange, alertaCertificado, emitindo, onEmitir, onConcluirSemNota }: EmitirNFCeDialogProps) {
  const { form, alterar, definirUf, definirCidade, cidadePreferida, buscando } = useFormularioNfce(open);
  const docRef = useRef<HTMLInputElement>(null);
  const [focou, setFocou] = useState(false);

  useEffect(() => {
    if (!open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- permite refocar na próxima abertura
      setFocou(false);
      return;
    }
    if (focou) return;
    const t = setTimeout(() => {
      docRef.current?.focus();
      setFocou(true);
    }, 50);
    return () => clearTimeout(t);
  }, [open, focou]);

  const emitir = (tipo: TipoImpressaoForm) => {
    if (emitindo) return;
    const erro = erroFormulario(form, tipo);
    if (erro) {
      toast.error(erro);
      return;
    }
    void onEmitir(montarDadosFormulario(form, tipo));
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const tipo = ATALHO_TIPO_IMPRESSAO[e.key];
    if (tipo) {
      e.preventDefault();
      emitir(tipo);
      return;
    }
    // Enter emite (exceto em botões, que já tratam o próprio clique).
    if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      emitir("completa");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !emitindo && onOpenChange(v)}>
      <DialogContent className="max-h-[95vh] max-w-6xl gap-0 overflow-hidden border-border bg-card p-0" onKeyDown={onKeyDown}>
        <div className="flex items-center gap-3 border-b border-border bg-gradient-to-r from-primary/10 to-transparent px-6 pb-4 pt-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/15">
            <FileText className="h-6 w-6 text-primary" />
          </div>
          <div>
            <DialogTitle className="font-heading text-xl">Emissão de NFC-e</DialogTitle>
            <DialogDescription>Destinatário opcional · F2 completa · F3 resumida · F4 e-mail · F6 sem impressão</DialogDescription>
          </div>
        </div>

        <div className="relative flex max-h-[calc(95vh-90px)]">
          <TiposImpressaoNfce alertaCertificado={alertaCertificado} emitindo={emitindo} onEmitir={emitir} onConcluirSemNota={onConcluirSemNota} />
          <div className="flex-1 space-y-5 overflow-y-auto p-6">
            <DestinatarioNfce ref={docRef} form={form} alterar={alterar} buscando={buscando} disabled={emitindo} />
            <EnderecoEntregaNfce
              form={form}
              alterar={alterar}
              definirUf={definirUf}
              definirCidade={definirCidade}
              cidadePreferida={cidadePreferida}
              disabled={emitindo}
            />
          </div>
          {emitindo && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/80 backdrop-blur-sm" role="status" aria-live="polite">
              <Loader2 className="h-12 w-12 animate-spin text-primary" />
              <p className="font-heading text-lg font-semibold">Emitindo NFC-e...</p>
              <p className="text-sm text-muted-foreground">Aguarde a resposta da SEFAZ (até 90 s).</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
