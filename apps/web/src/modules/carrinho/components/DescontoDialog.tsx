"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { Check, DollarSign, Loader2, Percent, TrendingDown, TrendingUp, X } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";
import { TecladoNumerico } from "@/shared/ui/TecladoNumerico";
import { cn } from "@/shared/ui/cn";
import { formatReais } from "@/shared/format";
import {
  ajustePrevisto,
  apagar,
  digitar,
  entradaInicial,
  erroDesconto,
  podeAplicar,
  textoVisor,
  valorDigitado,
  type EntradaDesconto,
  type TipoValor,
} from "../lib/desconto";

const CHAVE_ULTIMO = "pdv:desconto:ultimo";

function lerUltimo(): { tipo: TipoValor; desconto: boolean } {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_ULTIMO) ?? "null") as { tipo?: string; desconto?: boolean } | null;
    return { tipo: v?.tipo === "valor" ? "valor" : "percentual", desconto: v?.desconto !== false };
  } catch {
    return { tipo: "percentual", desconto: true };
  }
}

interface DescontoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subtotal: number;
  /** Ajuste já aplicado na venda (para editar). */
  atual: { tipo: TipoValor; valor: number; desconto: boolean } | null;
  aplicando: boolean;
  onAplicar: (valor: number, tipo: TipoValor, desconto: boolean) => void;
  onRemover: () => void;
}

/**
 * Porta do `DiscountDialog.tsx`: desconto ou acréscimo, em % ou R$, por toque ou teclado
 * (dígitos, Backspace, Delete/Esc limpa, Enter aplica, ←/→ ou −/+ alternam desconto/acréscimo,
 * ↑/↓ ou P/V alternam %/R$). O legado guardava o último tipo no localStorage mas sempre o
 * sobrescrevia ao abrir; aqui ele vale quando a venda ainda não tem ajuste.
 */
export function DescontoDialog({ open, onOpenChange, subtotal, atual, aplicando, onAplicar, onRemover }: DescontoDialogProps) {
  const [e, setE] = useState<EntradaDesconto>({ digitos: "0", tipo: "percentual", desconto: true });

  useEffect(() => {
    if (open) setE(entradaInicial(atual, lerUltimo()));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir
  }, [open]);

  const erro = erroDesconto(e, subtotal);
  const ajuste = ajustePrevisto(e, subtotal);

  const aplicar = () => {
    if (!podeAplicar(e, subtotal) || aplicando) return;
    localStorage.setItem(CHAVE_ULTIMO, JSON.stringify({ tipo: e.tipo, desconto: e.desconto }));
    onAplicar(valorDigitado(e), e.tipo, e.desconto);
  };

  const onKeyDown = (ev: KeyboardEvent) => {
    const k = ev.key;
    const acoes: Record<string, () => void> = {
      Backspace: () => setE((x) => ({ ...x, digitos: apagar(x.digitos) })),
      Delete: () => setE((x) => ({ ...x, digitos: "0" })),
      Enter: aplicar,
      ArrowLeft: () => setE((x) => ({ ...x, desconto: !x.desconto })),
      ArrowRight: () => setE((x) => ({ ...x, desconto: !x.desconto })),
      ArrowUp: () => setE((x) => ({ ...x, tipo: x.tipo === "percentual" ? "valor" : "percentual" })),
      ArrowDown: () => setE((x) => ({ ...x, tipo: x.tipo === "percentual" ? "valor" : "percentual" })),
      "-": () => setE((x) => ({ ...x, desconto: true })),
      "+": () => setE((x) => ({ ...x, desconto: false })),
      p: () => setE((x) => ({ ...x, tipo: "percentual" })),
      v: () => setE((x) => ({ ...x, tipo: "valor" })),
    };
    if (/^[0-9]$/.test(k)) {
      ev.preventDefault();
      setE((x) => ({ ...x, digitos: digitar(x, k) }));
    } else {
      const acao = acoes[k] ?? acoes[k.toLowerCase()];
      if (acao) {
        ev.preventDefault();
        acao();
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-3xl gap-0 overflow-hidden border-border bg-card p-0"
        onKeyDown={onKeyDown}
        onEscapeKeyDown={(ev) => {
          // Esc com valor digitado limpa o visor (legado); com o visor zerado, fecha.
          if (e.digitos !== "0") {
            ev.preventDefault();
            setE((x) => ({ ...x, digitos: "0" }));
          }
        }}
      >
        <div className="flex items-start justify-between border-b border-border bg-gradient-to-r from-primary/10 to-transparent px-6 pb-4 pt-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/15">
              <Percent className="h-6 w-6 text-primary" />
            </div>
            <div>
              <DialogTitle className="font-heading text-xl">Desconto ou acréscimo</DialogTitle>
              <DialogDescription>Ajuste no valor da venda</DialogDescription>
            </div>
          </div>
          <div className="pr-6 text-right">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Subtotal da venda</div>
            <div className="font-heading text-3xl font-bold text-primary">R$ {formatReais(subtotal)}</div>
          </div>
        </div>

        <div className="space-y-4 p-6">
          <div className="grid grid-cols-3 gap-4 rounded-xl border border-border bg-background/40 p-4 text-center">
            <Resumo rotulo="Subtotal" valor={`R$ ${formatReais(subtotal)}`} />
            <Resumo
              rotulo={e.desconto ? "Desconto" : "Acréscimo"}
              valor={`${e.desconto ? "-" : "+"}R$ ${formatReais(Math.abs(ajuste))}`}
              className={e.desconto ? "text-destructive" : "text-success"}
            />
            <Resumo rotulo="Novo total" valor={`R$ ${formatReais(subtotal + ajuste)}`} className="text-warning" testId="novo-total" />
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-4">
              <Alternador
                rotulo="Tipo de operação"
                opcoes={[
                  { ativo: e.desconto, icone: TrendingDown, texto: "Desconto", tecla: "(-)", onClick: () => setE((x) => ({ ...x, desconto: true })) },
                  { ativo: !e.desconto, icone: TrendingUp, texto: "Acréscimo", tecla: "(+)", onClick: () => setE((x) => ({ ...x, desconto: false })) },
                ]}
              />
              <Alternador
                rotulo="Tipo de valor"
                opcoes={[
                  { ativo: e.tipo === "percentual", icone: Percent, texto: "Porcentagem", tecla: "(P)", onClick: () => setE((x) => ({ ...x, tipo: "percentual" })) },
                  { ativo: e.tipo === "valor", icone: DollarSign, texto: "Valor fixo", tecla: "(V)", onClick: () => setE((x) => ({ ...x, tipo: "valor" })) },
                ]}
              />
              <div className={cn("rounded-xl border bg-background p-4 text-center", erro ? "border-destructive ring-2 ring-destructive/40" : "border-primary/30")}>
                <div className={cn("font-heading text-4xl font-bold", erro && "text-destructive")} data-testid="visor-desconto">
                  {textoVisor(e)}
                </div>
                {erro && <div className="mt-2 text-xs font-medium text-destructive">{erro}</div>}
              </div>
            </div>
            <TecladoNumerico
              duploZero
              disabled={aplicando}
              onTecla={(t) => setE((x) => ({ ...x, digitos: digitar(x, t) }))}
              onApagar={() => setE((x) => ({ ...x, digitos: apagar(x.digitos) }))}
              onLimpar={() => setE((x) => ({ ...x, digitos: "0" }))}
            />
          </div>

          <div className="flex justify-center gap-3 pt-2">
            {atual && (
              <Button variant="outline" className="h-12 min-w-32" disabled={aplicando} onClick={onRemover}>
                <X className="h-4 w-4" /> Remover
              </Button>
            )}
            <Button variant="outline" className="h-12 min-w-32" disabled={aplicando} onClick={() => onOpenChange(false)}>
              <X className="h-4 w-4" /> Cancelar
            </Button>
            <Button
              className="h-12 min-w-32 bg-success text-success-foreground hover:bg-success/90"
              disabled={!podeAplicar(e, subtotal) || aplicando}
              onClick={aplicar}
            >
              {aplicando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Aplicar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Resumo({ rotulo, valor, className, testId }: { rotulo: string; valor: string; className?: string; testId?: string }) {
  return (
    <div className="space-y-1">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{rotulo}</div>
      <div className={cn("text-lg font-semibold", className)} data-testid={testId}>
        {valor}
      </div>
    </div>
  );
}

interface OpcaoAlternador {
  ativo: boolean;
  icone: typeof Percent;
  texto: string;
  tecla: string;
  onClick: () => void;
}

function Alternador({ rotulo, opcoes }: { rotulo: string; opcoes: OpcaoAlternador[] }) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium text-muted-foreground">{rotulo}</p>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={rotulo}>
        {opcoes.map(({ ativo, icone: Icone, texto, tecla, onClick }) => (
          <button
            key={texto}
            type="button"
            role="radio"
            aria-checked={ativo}
            onClick={onClick}
            className={cn(
              "relative flex h-16 flex-col items-center justify-center rounded-xl border-2 transition-colors",
              ativo ? "border-primary bg-primary/15 text-primary" : "border-border bg-background/40 hover:bg-secondary",
            )}
          >
            <span className="absolute right-2 top-1 text-[10px] text-muted-foreground">{tecla}</span>
            <Icone className="mb-1 h-5 w-5" />
            <span className="text-xs font-medium">{texto}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
