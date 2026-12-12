"use client";

import { Check } from "lucide-react";
import { cn } from "@/shared/ui/cn";
import { formatCentavos } from "@/shared/format";
import { ehParcelado, rotuloDaOpcao } from "../lib/opcoes";
import { PASSOS_POS, type EstadoPOS, type PassoPOS } from "../lib/wizard";

/** Indicador dos 6 passos (o 5, parcelas, aparece riscado quando a opção é à vista). */
export function POSStepper({ passo, estado }: { passo: PassoPOS; estado: EstadoPOS }) {
  const pulaParcelas = passo >= 4 && !ehParcelado(estado.opcao);
  return (
    <ol className="flex items-center gap-1" aria-label="Passos">
      {PASSOS_POS.map((p, i) => {
        const feito = p.passo < passo;
        const atual = p.passo === passo;
        const pulado = p.passo === 5 && pulaParcelas;
        return (
          <li key={p.passo} className="flex flex-1 items-center gap-1" aria-current={atual ? "step" : undefined}>
            <span
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
                atual && "border-primary bg-primary text-primary-foreground",
                feito && !pulado && "border-success/60 bg-success/15 text-success",
                !atual && !feito && "border-border text-muted-foreground",
                pulado && "opacity-40",
              )}
            >
              {feito && !pulado ? <Check className="h-3.5 w-3.5" /> : p.passo}
            </span>
            <span className={cn("hidden truncate text-xs md:inline", atual ? "font-semibold text-foreground" : "text-muted-foreground", pulado && "line-through")}>{p.rotulo}</span>
            {i < PASSOS_POS.length - 1 && <span className="mx-1 h-px flex-1 bg-border" />}
          </li>
        );
      })}
    </ol>
  );
}

/** Resumo das escolhas já feitas (valor, adquirente, bandeira, opção, parcelas). */
export function ResumoPOS({ passo, estado }: { passo: PassoPOS; estado: EstadoPOS }) {
  const itens: [string, string][] = [["Valor", `R$ ${formatCentavos(estado.valorCentavos)}`]];
  if (passo > 2 && estado.adquirente) itens.push(["Adquirente", estado.adquirente.str_adquirente]);
  if (passo > 3 && estado.bandeira) itens.push(["Bandeira", estado.bandeira.str_descricao]);
  if (passo > 4) itens.push(["Opção", rotuloDaOpcao(estado.opcao)]);
  if (passo > 5 && ehParcelado(estado.opcao)) itens.push(["Parcelas", `${estado.parcelas}x`]);
  if (passo === 1) return null;
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-1 rounded-xl border border-border bg-background/40 px-4 py-2 text-sm" data-testid="resumo-pos">
      {itens.map(([r, v]) => (
        <div key={r} className="flex gap-1.5">
          <dt className="text-muted-foreground">{r}:</dt>
          <dd className="font-semibold">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
