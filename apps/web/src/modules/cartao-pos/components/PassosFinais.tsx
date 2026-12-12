"use client";

import { useRef, type KeyboardEvent } from "react";
import { Calendar, CreditCard, Hash, Loader2, Wallet } from "lucide-react";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { cn } from "@/shared/ui/cn";
import { formatCentavos } from "@/shared/format";
import type { CartaoPOSWizard } from "../hooks/use-cartao-pos-wizard";
import { ehParcelado, type OpcaoPagamentoPOS } from "../lib/opcoes";

const ICONE: Record<OpcaoPagamentoPOS, typeof Wallet> = { DEBITO: Wallet, CREDITO: CreditCard, PARCELADO_LOJA: Calendar, PARCELADO_ADM: Hash };

/** Navegação ←/→/↑/↓ entre botões irmãos de uma grade. */
function moverFoco(e: KeyboardEvent<HTMLElement>, delta: number) {
  const irmaos = Array.from(e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("button:not([disabled])") ?? []);
  const i = irmaos.indexOf(e.currentTarget as HTMLButtonElement);
  irmaos[Math.max(0, Math.min(irmaos.length - 1, i + delta))]?.focus();
}

/** Passo 4: débito / crédito / parcelado loja / parcelado ADM, habilitados pelo plano. */
export function StepOpcaoPagamento({ w }: { w: CartaoPOSWizard }) {
  const { opcoes, plano } = w.catalogo;
  if (plano.isLoading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }
  const nenhuma = opcoes.every((o) => !o.habilitada);
  return (
    <div className="space-y-3">
      {nenhuma && <p className="text-sm text-warning">Nenhum plano cadastrado para esta bandeira neste adquirente.</p>}
      <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Opção de pagamento">
        {opcoes.map((o) => {
          const Icone = ICONE[o.valor];
          const ativo = w.estado.opcao === o.valor;
          return (
            <button
              key={o.valor}
              type="button"
              role="radio"
              aria-checked={ativo}
              disabled={!o.habilitada}
              autoFocus={ativo && o.habilitada}
              onClick={() => w.escolherOpcao(o.valor)}
              onDoubleClick={() => w.avancar({ opcao: o.valor, parcelas: ehParcelado(o.valor) ? 0 : 1 })}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" || e.key === "ArrowRight") {
                  e.preventDefault();
                  moverFoco(e, 1);
                } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
                  e.preventDefault();
                  moverFoco(e, -1);
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  e.stopPropagation();
                  // Enter na opção já marcada mantém as parcelas escolhidas; numa nova, troca e avança.
                  if (!ativo) w.escolherOpcao(o.valor);
                  w.avancar(ativo ? { opcao: o.valor } : { opcao: o.valor, parcelas: ehParcelado(o.valor) ? 0 : 1 });
                }
              }}
              className={cn(
                "flex items-center gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40",
                ativo ? "border-primary bg-primary/15" : "border-border bg-background/40 hover:border-primary/40 hover:bg-primary/10",
              )}
            >
              <Icone className={cn("h-6 w-6", ativo ? "text-primary" : "text-muted-foreground")} />
              <span>
                <span className="block font-heading font-semibold">{o.rotulo}</span>
                <span className="block text-xs text-muted-foreground">{o.descricao}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Passo 5 (só parcelado): número de parcelas do plano, com o valor de cada uma. */
export function StepParcelas({ w }: { w: CartaoPOSWizard }) {
  const { parcelas } = w.catalogo;
  const selecionada = w.estado.parcelas;
  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4" role="radiogroup" aria-label="Parcelas">
      {parcelas.map((n, i) => {
        const ativo = selecionada === n;
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={ativo}
            autoFocus={ativo || (selecionada <= 0 && i === 0)}
            onClick={() => w.escolherParcelas(n)}
            onDoubleClick={() => w.avancar({ parcelas: n })}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                e.preventDefault();
                moverFoco(e, 1);
              } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                e.preventDefault();
                moverFoco(e, -1);
              } else if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                w.escolherParcelas(n);
                w.avancar({ parcelas: n });
              }
            }}
            className={cn(
              "rounded-xl border p-3 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              ativo ? "border-primary bg-primary/15 text-primary" : "border-border bg-background/40 hover:border-primary/40 hover:bg-primary/10",
            )}
          >
            <span className="block font-heading text-xl font-bold">{n}x</span>
            <span className="block text-xs text-muted-foreground">R$ {formatCentavos(Math.round(w.estado.valorCentavos / n))}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Passo 6: CV/DOC/NSU (opcional) e autorização (obrigatória). Enter no CV vai à autorização; na autorização confirma. */
export function StepCvAutorizacao({ w, disabled }: { w: CartaoPOSWizard; disabled?: boolean }) {
  const autorizacaoRef = useRef<HTMLInputElement>(null);
  const cvRef = useRef<HTMLInputElement>(null);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="pos-cvdoc">CV/DOC/NSU</Label>
        <Input
          id="pos-cvdoc"
          ref={cvRef}
          autoFocus
          className="h-12"
          placeholder="Número do documento"
          value={w.estado.cvDocNsu}
          disabled={disabled}
          onChange={(e) => w.setCvDocNsu(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === "ArrowDown") {
              e.preventDefault();
              e.stopPropagation();
              autorizacaoRef.current?.focus();
            }
          }}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pos-autorizacao">Autorização *</Label>
        <Input
          id="pos-autorizacao"
          ref={autorizacaoRef}
          className="h-12"
          placeholder="Código de autorização"
          value={w.estado.autorizacao}
          disabled={disabled}
          onChange={(e) => w.setAutorizacao(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp") {
              e.preventDefault();
              cvRef.current?.focus();
            } else if (e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              w.avancar();
            }
          }}
        />
      </div>
    </div>
  );
}
