"use client";

import type { KeyboardEvent } from "react";
import { CreditCard } from "lucide-react";
import type { BlocoTefAdd, FormaPagamento } from "@/modules/pagamentos/api/tipos";
import { capitalizarPalavras } from "@/modules/pagamentos/lib/formas";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";
import { formatCentavos } from "@/shared/format";
import { useCartaoPOSWizard } from "../hooks/use-cartao-pos-wizard";
import { StepAdquirente, StepBandeira, StepValor } from "./Passos";
import { StepCvAutorizacao, StepOpcaoPagamento, StepParcelas } from "./PassosFinais";
import { POSStepper, ResumoPOS } from "./POSStepper";
import { WizardFooter } from "./WizardFooter";

// CONTRATO INTERNO DO WEB-2 (Checkout → Cartão POS). Implementação: ver telas.md §3.4.
export interface CartaoPOSConfirmacao {
  /** Valor do pagamento, em reais. */
  valor: number;
  parcelas: number;
  /** Bloco `tef` (`FoiInformado: true`, `TefPos: "1"`) com adquirente, bandeira, opção e CV/DOC. */
  tef: BlocoTefAdd;
  /** Texto curto para o toast, ex.: "Crédito - VISA". */
  descricao: string;
}

export interface CartaoPOSDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  forma: FormaPagamento;
  restanteCentavos: number;
  totalCentavos: number;
  processando?: boolean;
  onConfirmar: (dados: CartaoPOSConfirmacao) => void | Promise<void>;
}

const TITULOS = ["", "Valor do pagamento", "Adquirente", "Bandeira", "Opção de pagamento", "Parcelas", "CV/DOC e autorização"];

/**
 * Cartão POS (maquininha manual, forma 601): wizard Valor → Adquirente → Bandeira → Opção →
 * Parcelas (só parcelado) → CV/DOC + Autorização. Devolve o bloco `tef` ao Checkout, que grava.
 * Teclado: Enter avança, Esc volta um passo (no 1º fecha), setas nas listas.
 */
export function CartaoPOSDialog({ open, onOpenChange, forma, restanteCentavos, totalCentavos, processando, onConfirmar }: CartaoPOSDialogProps) {
  const w = useCartaoPOSWizard({ aberto: open, restanteCentavos, permitirTroco: forma.permitir_troco, onConfirmar });
  const { passo, estado } = w;

  const onKeyDown = (e: KeyboardEvent) => {
    if (processando) return;
    if (passo === 1) {
      if (w.valor.tratarTecla(e)) return;
      if (e.key === "Enter") {
        e.preventDefault();
        w.avancar();
      }
    } else if (passo === 4 && e.key === "Enter") {
      e.preventDefault();
      w.avancar();
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !processando && onOpenChange(v)}>
      <DialogContent
        className="max-w-3xl gap-0 overflow-hidden border-border bg-card p-0"
        onKeyDown={onKeyDown}
        onEscapeKeyDown={(e) => {
          // Esc volta um passo; no primeiro, fecha (comportamento padrão do diálogo).
          if (processando || passo > 1) e.preventDefault();
          if (!processando && passo > 1) w.voltar();
        }}
      >
        <div className="space-y-4 border-b border-border bg-gradient-to-r from-primary/10 to-transparent px-6 pb-4 pt-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/15">
                <CreditCard className="h-6 w-6 text-primary" />
              </div>
              <div>
                <DialogTitle className="font-heading text-xl">{capitalizarPalavras(forma.descricao)}</DialogTitle>
                <DialogDescription>
                  Passo {passo} de 6 · {TITULOS[passo]}
                </DialogDescription>
              </div>
            </div>
            <div className="pr-6 text-right">
              <div className="text-xs uppercase tracking-wider text-muted-foreground">Valor a receber</div>
              <div className="font-heading text-3xl font-bold text-warning">R$ {formatCentavos(restanteCentavos)}</div>
              <div className="text-xs text-muted-foreground">Total da venda R$ {formatCentavos(totalCentavos)}</div>
            </div>
          </div>
          <POSStepper passo={passo} estado={estado} />
        </div>

        <div className="space-y-4 p-6">
          <ResumoPOS passo={passo} estado={estado} />
          {passo === 1 && <StepValor w={w} permitirTroco={forma.permitir_troco} disabled={processando} />}
          {passo === 2 && <StepAdquirente w={w} />}
          {passo === 3 && <StepBandeira w={w} />}
          {passo === 4 && <StepOpcaoPagamento w={w} />}
          {passo === 5 && <StepParcelas w={w} />}
          {passo === 6 && <StepCvAutorizacao w={w} disabled={processando} />}
        </div>

        <WizardFooter
          primeiro={passo === 1}
          ultimo={passo === 6}
          processando={processando}
          podeConfirmar={estado.autorizacao.trim().length > 0}
          onCancelar={() => onOpenChange(false)}
          onVoltar={w.voltar}
          onAvancar={() => w.avancar()}
        />
      </DialogContent>
    </Dialog>
  );
}
