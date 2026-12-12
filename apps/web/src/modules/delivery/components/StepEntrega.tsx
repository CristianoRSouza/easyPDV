"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Banknote, CreditCard, QrCode } from "lucide-react";
import { apagarCentavos, digitarCentavos } from "@/modules/pagamentos/lib/centavos";
import { formatCentavos } from "@/shared/format";
import { cn } from "@/shared/ui/cn";
import { Label } from "@/shared/ui/primitives/label";
import { TecladoNumerico } from "@/shared/ui/TecladoNumerico";
import type { MotoboyOpcao } from "../api/delivery-api";
import { FORMAS_ENTREGA, totalComTaxaCentavos, trocoEntregaCentavos, type EntregaDelivery } from "../lib/delivery";
import { NavegacaoPasso } from "./DeliveryStepper";
import { classeSelectNativo } from "./UfCidadeSelect";

type CampoValor = "taxaCentavos" | "valorPagoCentavos";

interface StepEntregaProps {
  valorCentavos: number;
  entrega: EntregaDelivery;
  onEntrega: (e: EntregaDelivery) => void;
  motoboys: MotoboyOpcao[];
  carregandoMotoboys: boolean;
  onVoltar: () => void;
  onAvancar: () => void;
}

/** Passo Entrega: taxa, forma de pagamento na entrega, valor pago/troco (só dinheiro) e motoboy. */
export function StepEntrega({ valorCentavos, entrega, onEntrega, motoboys, carregandoMotoboys, onVoltar, onAvancar }: StepEntregaProps) {
  const taxaRef = useRef<HTMLDivElement>(null);
  const formasRef = useRef<HTMLDivElement>(null);
  const pagoRef = useRef<HTMLDivElement>(null);
  const motoboyRef = useRef<HTMLSelectElement>(null);
  const [ativo, setAtivo] = useState<CampoValor>("taxaCentavos");
  const [tocados, setTocados] = useState<Record<CampoValor, boolean>>({ taxaCentavos: false, valorPagoCentavos: false });

  useEffect(() => {
    taxaRef.current?.focus();
  }, []);

  const comTroco = !!entrega.forma?.permiteTroco;
  const total = totalComTaxaCentavos(valorCentavos, entrega);
  const insuficiente = comTroco && entrega.valorPagoCentavos > 0 && entrega.valorPagoCentavos < total;

  const digitar = (campo: CampoValor, tecla: string) => {
    onEntrega({ ...entrega, [campo]: digitarCentavos(entrega[campo], tecla, !tocados[campo]) });
    setTocados((t) => ({ ...t, [campo]: true }));
  };
  const apagar = (campo: CampoValor) => {
    onEntrega({ ...entrega, [campo]: apagarCentavos(entrega[campo]) });
    setTocados((t) => ({ ...t, [campo]: true }));
  };

  const teclaValor = (campo: CampoValor, proximo: () => void) => (e: KeyboardEvent) => {
    if (/^[0-9]$/.test(e.key)) digitar(campo, e.key);
    else if (e.key === "Backspace") apagar(campo);
    else if (e.key === "Enter" || e.key === "ArrowDown") proximo();
    else return;
    e.preventDefault();
  };

  const focarForma = (i: number) => formasRef.current?.querySelectorAll("button")[i]?.focus();
  const depoisDaForma = (permiteTroco: boolean) => setTimeout(() => (permiteTroco ? pagoRef.current : motoboyRef.current)?.focus(), 0);

  const teclaForma = (i: number) => (e: KeyboardEvent) => {
    const mover: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 2, ArrowUp: -2 };
    if (e.key in mover) {
      e.preventDefault();
      const alvo = i + mover[e.key]!;
      if (alvo >= 0 && alvo < FORMAS_ENTREGA.length) focarForma(alvo);
      else if (alvo < 0) taxaRef.current?.focus();
      else depoisDaForma(comTroco);
    }
  };

  const campoValor = (campo: CampoValor, ref: React.RefObject<HTMLDivElement | null>, rotulo: string, proximo: () => void, erro?: boolean) => (
    <div className="space-y-1.5">
      <Label>{rotulo}</Label>
      <div
        ref={ref}
        tabIndex={0}
        role="textbox"
        aria-label={rotulo}
        onFocus={() => setAtivo(campo)}
        onKeyDown={teclaValor(campo, proximo)}
        className={cn(
          "flex h-12 cursor-text items-center justify-center rounded-md border border-input bg-background font-heading text-xl font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          ativo === campo && "border-primary/60",
          erro && "border-destructive text-destructive",
        )}
      >
        R$ {formatCentavos(entrega[campo])}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-6 md:grid-cols-[1fr_16rem]">
        <div className="space-y-4">
          {campoValor("taxaCentavos", taxaRef, "Taxa de entrega", () => focarForma(0))}
          <div className="space-y-1.5">
            <Label>Pagamento na entrega</Label>
            <div ref={formasRef} className="grid grid-cols-2 gap-2">
              {FORMAS_ENTREGA.map((f, i) => {
                const Icone = f.codigo === "1" ? Banknote : f.codigo === "4" ? QrCode : CreditCard;
                const sel = entrega.forma?.codigo === f.codigo;
                return (
                  <button
                    key={f.codigo}
                    type="button"
                    aria-pressed={sel}
                    onKeyDown={teclaForma(i)}
                    onClick={() => {
                      onEntrega({ ...entrega, forma: f });
                      depoisDaForma(f.permiteTroco);
                    }}
                    className={cn(
                      "flex h-11 items-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      sel ? "border-primary bg-primary/15 text-primary" : "border-border bg-background/40 hover:border-primary/40",
                    )}
                  >
                    <Icone className="h-4 w-4" /> {f.descricao}
                  </button>
                );
              })}
            </div>
          </div>
          {comTroco && (
            <div className="grid grid-cols-2 gap-3">
              {campoValor("valorPagoCentavos", pagoRef, "Valor a pagar na entrega", () => motoboyRef.current?.focus(), insuficiente)}
              <div className="space-y-1.5">
                <Label>Troco</Label>
                <div className="flex h-12 items-center justify-center rounded-md border border-border bg-background/40 font-heading text-xl font-semibold text-success" data-testid="troco-entrega">
                  R$ {formatCentavos(trocoEntregaCentavos(valorCentavos, entrega))}
                </div>
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="delivery-motoboy">Motoboy</Label>
            <select
              id="delivery-motoboy"
              ref={motoboyRef}
              className={classeSelectNativo}
              value={entrega.motoboy}
              onChange={(e) => onEntrega({ ...entrega, motoboy: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  onAvancar();
                }
              }}
            >
              <option value="">{carregandoMotoboys ? "Carregando..." : "Selecione o motoboy"}</option>
              {motoboys.map((m) => (
                <option key={m.codigo} value={m.codigo}>
                  {m.nome}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-center text-xs text-muted-foreground">{ativo === "taxaCentavos" ? "Taxa de entrega" : "Valor a pagar"}</p>
          <TecladoNumerico
            duploZero
            onTecla={(t) => digitar(ativo, t)}
            onApagar={() => apagar(ativo)}
            onLimpar={() => onEntrega({ ...entrega, [ativo]: 0 })}
          />
          <p className="text-center text-sm">
            Total com taxa: <strong>R$ {formatCentavos(total)}</strong>
          </p>
        </div>
      </div>
      <NavegacaoPasso onVoltar={onVoltar} onAvancar={onAvancar} />
    </div>
  );
}
