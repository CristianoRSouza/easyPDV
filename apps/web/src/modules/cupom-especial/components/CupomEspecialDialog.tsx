"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronLeft, ChevronRight, Loader2, Ticket, X } from "lucide-react";
import type { FormaPagamento } from "@/modules/pagamentos/api/tipos";
import { PainelValor, ResumoValor } from "@/modules/pagamentos/components/PainelValor";
import { useValorCentavos } from "@/modules/pagamentos/hooks/use-valor-centavos";
import { paraReais, trocoNaoPermitido } from "@/modules/pagamentos/lib/centavos";
import { formatCentavos } from "@/shared/format";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";
import { cn } from "@/shared/ui/cn";
import { useFormasFiscais } from "../hooks/use-formas-fiscais";
import { moverFoco } from "../lib/navegacao";

// CONTRATO INTERNO DO WEB-2 (Checkout → Cupom especial, forma 7).
export interface CupomEspecialConfirmacao {
  /** Valor em reais. */
  valor: number;
  /** Forma fiscal (tPag) escolhida em `/nfce/formapagto`. */
  formaFiscal: { codigo: string; descricao: string };
}

export interface CupomEspecialDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  forma: FormaPagamento;
  valorInicialCentavos: number;
  restanteCentavos: number;
  processando?: boolean;
  onConfirmar: (dados: CupomEspecialConfirmacao) => void | Promise<void>;
}

/**
 * Cupom especial (forma 7): passo 1 valor, passo 2 forma fiscal da NFC-e. Teclado: dígitos,
 * Enter avança/confirma, setas na grade (2 colunas), Backspace no passo 2 volta, Esc fecha.
 */
export function CupomEspecialDialog({ open, onOpenChange, forma, valorInicialCentavos, restanteCentavos, processando, onConfirmar }: CupomEspecialDialogProps) {
  const valor = useValorCentavos(valorInicialCentavos, open);
  const formas = useFormasFiscais(open);
  const lista = formas.data ?? [];
  const [passo, setPasso] = useState<1 | 2>(1);
  const [foco, setFoco] = useState(0);
  const [selecionada, setSelecionada] = useState<string | null>(null);
  const botoes = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicia a cada abertura
      setPasso(1);
      setFoco(0);
      setSelecionada(null);
    }
  }, [open]);

  useEffect(() => {
    if (passo === 2) botoes.current[foco]?.focus();
  }, [passo, foco]);

  const valorBloqueado = valor.centavos <= 0 || trocoNaoPermitido(valor.centavos, restanteCentavos, forma.permitir_troco);

  const confirmar = (codigo: string | null = selecionada) => {
    const f = lista.find((x) => x.str_codigo_formapgto === codigo);
    if (!f || processando || valorBloqueado) return;
    void onConfirmar({ valor: paraReais(valor.centavos), formaFiscal: { codigo: f.str_codigo_formapgto, descricao: f.str_formapgto } });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (processando) return;
    if (passo === 1) {
      if (valor.tratarTecla(e)) return;
      if (e.key === "Enter" && !valorBloqueado) {
        e.preventDefault();
        setPasso(2);
      }
      return;
    }
    const novo = moverFoco(e.key, foco, lista.length, 2);
    if (novo !== null) {
      e.preventDefault();
      setFoco(novo);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const f = lista[foco];
      if (!f) return;
      // Primeiro Enter seleciona; o segundo (na mesma) confirma, como no legado.
      if (selecionada === f.str_codigo_formapgto) confirmar(f.str_codigo_formapgto);
      else setSelecionada(f.str_codigo_formapgto);
    } else if (e.key === "Backspace") {
      e.preventDefault();
      setPasso(1);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !processando && onOpenChange(v)}>
      <DialogContent className="max-w-3xl gap-0 overflow-hidden border-border bg-card p-0" onKeyDown={onKeyDown}>
        <div className="flex items-start justify-between border-b border-border bg-gradient-to-r from-primary/10 to-transparent px-6 pb-4 pt-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/15">
              <Ticket className="h-6 w-6 text-primary" />
            </div>
            <div>
              <DialogTitle className="font-heading text-xl">Cupom especial</DialogTitle>
              <DialogDescription>Passo {passo} de 2 · {passo === 1 ? "Valor" : "Forma de pagamento fiscal"}</DialogDescription>
            </div>
          </div>
          <div className="pr-6 text-right">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Valor a receber</div>
            <div className="font-heading text-3xl font-bold text-warning">R$ {formatCentavos(restanteCentavos)}</div>
          </div>
        </div>

        <div className="space-y-4 p-6">
          <ResumoValor valorCentavos={valor.centavos} restanteCentavos={restanteCentavos} rotuloValor="Valor cupom" />
          {passo === 1 ? (
            <PainelValor
              valorCentavos={valor.centavos}
              destacar={!valor.tocado}
              restanteCentavos={restanteCentavos}
              permitirTroco={forma.permitir_troco}
              onTecla={valor.digitar}
              onApagar={valor.apagar}
              onLimpar={valor.limpar}
              disabled={processando}
            />
          ) : formas.isLoading ? (
            <div className="flex justify-center py-10" aria-label="Carregando formas fiscais">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : lista.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Nenhuma forma de pagamento fiscal cadastrada.</p>
          ) : (
            <div className="grid max-h-80 grid-cols-2 gap-2 overflow-y-auto p-1" role="listbox" aria-label="Formas de pagamento fiscais">
              {lista.map((f, i) => {
                const ativa = selecionada === f.str_codigo_formapgto;
                return (
                  <button
                    key={f.str_codigo_formapgto}
                    ref={(el) => {
                      botoes.current[i] = el;
                    }}
                    type="button"
                    role="option"
                    aria-selected={ativa}
                    tabIndex={i === foco ? 0 : -1}
                    onClick={() => {
                      setFoco(i);
                      setSelecionada(f.str_codigo_formapgto);
                    }}
                    onDoubleClick={() => confirmar(f.str_codigo_formapgto)}
                    className={cn(
                      "flex h-14 items-center gap-3 rounded-xl border px-4 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      ativa ? "border-primary bg-primary/15 text-primary" : "border-border bg-background/40 hover:border-primary/40 hover:bg-primary/10",
                    )}
                  >
                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{f.str_codigo_formapgto}</span>
                    <span className="flex-1 truncate">{f.str_formapgto}</span>
                    {ativa && <Check className="h-4 w-4" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex justify-between gap-3 border-t border-border px-6 py-4">
          {passo === 1 ? (
            <Button type="button" variant="outline" className="h-12" disabled={processando} onClick={() => onOpenChange(false)}>
              <X className="h-4 w-4" /> Cancela
            </Button>
          ) : (
            <Button type="button" variant="outline" className="h-12" disabled={processando} onClick={() => setPasso(1)}>
              <ChevronLeft className="h-4 w-4" /> Voltar
            </Button>
          )}
          {passo === 1 ? (
            <Button type="button" className="h-12" disabled={valorBloqueado} onClick={() => setPasso(2)}>
              Próximo <ChevronRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button type="button" className="h-12 bg-success text-success-foreground hover:bg-success/90" disabled={!selecionada || processando} onClick={() => confirmar()}>
              {processando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Confirma
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
