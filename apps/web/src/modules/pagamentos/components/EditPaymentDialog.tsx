"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { Clock, DollarSign, FileCheck, Hash, Loader2, Pencil } from "lucide-react";
import { formatCentavos } from "@/shared/format";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { formatarDataBR, hojeBrasilia, prazoDoVencimento, vencimentoDoPrazo } from "../lib/datas";
import type { Pagamento } from "../lib/mapear-pagamento";

export interface EdicaoPagamento {
  valorCentavos: number;
  prazo: number;
  /** "YYYY-MM-DD". */
  dataVencimento: string;
  numeroDocumento: string;
}

export interface EditPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pagamento: Pagamento | null;
  salvando?: boolean;
  onSalvar: (dados: EdicaoPagamento) => void | Promise<void>;
}

type Campo = RefObject<HTMLInputElement | HTMLButtonElement | null>;

/**
 * Edita valor, prazo ↔ vencimento (interligados, base = hoje em Brasília) e nº do documento.
 * Enter/↓ vai ao próximo campo, ↑ volta (como o legado).
 */
export function EditPaymentDialog({ open, onOpenChange, pagamento, salvando, onSalvar }: EditPaymentDialogProps) {
  const [valorCentavos, setValorCentavos] = useState(0);
  const [prazo, setPrazo] = useState(0);
  const [vencimento, setVencimento] = useState("");
  const [documento, setDocumento] = useState("");
  const valorRef = useRef<HTMLInputElement>(null);
  const prazoRef = useRef<HTMLInputElement>(null);
  const vencimentoRef = useRef<HTMLInputElement>(null);
  const documentoRef = useRef<HTMLInputElement>(null);
  const salvarRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open || !pagamento) return;
    /* eslint-disable react-hooks/set-state-in-effect -- carrega o pagamento a cada abertura */
    setValorCentavos(pagamento.valorCentavos);
    setPrazo(pagamento.prazo);
    setVencimento(pagamento.dataVencimento || hojeBrasilia());
    setDocumento(pagamento.numeroDocumento);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [open, pagamento]);

  const mudarPrazo = (n: number) => {
    const p = Math.max(0, Math.round(n || 0));
    setPrazo(p);
    setVencimento(vencimentoDoPrazo(p));
  };
  const mudarVencimento = (d: string) => {
    if (!d) return;
    setVencimento(d);
    setPrazo(prazoDoVencimento(d));
  };

  const navegar = (e: KeyboardEvent, proximo?: Campo, anterior?: Campo) => {
    if (e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      proximo?.current?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      anterior?.current?.focus();
    }
  };

  const podeSalvar = !!vencimento && valorCentavos > 0 && !salvando;
  const salvar = () => {
    if (!podeSalvar) return;
    void onSalvar({ valorCentavos, prazo, dataVencimento: vencimento, numeroDocumento: documento.trim() });
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !salvando && onOpenChange(v)}>
      <DialogContent className="border-border bg-card sm:max-w-[550px]">
        <div className="space-y-2">
          <DialogTitle className="flex items-center gap-2 font-heading text-2xl">
            <Pencil className="h-5 w-5 text-primary" /> Editar pagamento
          </DialogTitle>
          <DialogDescription asChild>
            <div className="rounded-md bg-muted/50 p-2">
              <p className="text-sm font-semibold text-foreground">{pagamento?.descricao}</p>
              <div className="mt-1 flex gap-3 text-xs text-muted-foreground">
                {pagamento?.itemFormaPagto ? (
                  <span className="flex items-center gap-1">
                    <Hash className="h-3 w-3" /> Item #{pagamento.itemFormaPagto}
                  </span>
                ) : null}
                {pagamento?.codigoAReceber && (
                  <span className="flex items-center gap-1">
                    <FileCheck className="h-3 w-3" /> Receber: {pagamento.codigoAReceber}
                  </span>
                )}
              </div>
            </div>
          </DialogDescription>
        </div>

        <div className="space-y-5 py-2">
          <div className="space-y-2 rounded-lg border-2 border-primary/30 bg-primary/5 p-4">
            <Label htmlFor="editar-valor" className="flex items-center gap-2 text-base font-semibold text-primary">
              <DollarSign className="h-4 w-4" /> Valor do pagamento
            </Label>
            <Input
              ref={valorRef}
              id="editar-valor"
              inputMode="numeric"
              autoFocus
              value={`R$ ${formatCentavos(valorCentavos)}`}
              onChange={(e) => setValorCentavos(Number(e.target.value.replace(/\D/g, "")) || 0)}
              onKeyDown={(e) => navegar(e, prazoRef)}
              className="h-14 font-heading text-2xl font-bold text-primary"
            />
          </div>

          <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-4">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-semibold">Prazo e vencimento</span>
              <span className="ml-auto text-xs text-muted-foreground">(campos interligados)</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="editar-prazo">Prazo (dias)</Label>
                <Input ref={prazoRef} id="editar-prazo" type="number" min={0} step={1} value={prazo} onChange={(e) => mudarPrazo(Number(e.target.value))} onKeyDown={(e) => navegar(e, vencimentoRef, valorRef)} className="h-11" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="editar-vencimento">Vencimento</Label>
                <Input ref={vencimentoRef} id="editar-vencimento" type="date" value={vencimento} onChange={(e) => mudarVencimento(e.target.value)} onKeyDown={(e) => navegar(e, documentoRef, prazoRef)} className="h-11" />
              </div>
            </div>
            {vencimento && <p className="text-xs font-medium text-muted-foreground">Vencimento: {formatarDataBR(vencimento)}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="editar-documento">Número do documento</Label>
            <Input ref={documentoRef} id="editar-documento" value={documento} maxLength={50} placeholder="Ex.: CC123-4A" onChange={(e) => setDocumento(e.target.value)} onKeyDown={(e) => navegar(e, salvarRef, vencimentoRef)} className="h-11" />
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-border pt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={salvando}>
            Cancelar
          </Button>
          <Button ref={salvarRef} onClick={salvar} disabled={!podeSalvar}>
            {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileCheck className="mr-2 h-4 w-4" />}
            Salvar alterações
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
