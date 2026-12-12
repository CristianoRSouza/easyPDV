"use client";

import { useEffect, useRef } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { cn } from "@/shared/ui/cn";
import type { ParcelamentoForm } from "../hooks/use-parcelamento-form";
import { CaixaMarcar, navegar } from "./campos";
import { PreviaParcelas } from "./PreviaParcelas";

/** Passo 2: entrada opcional (prazo ↔ data) e se o prazo das parcelas conta a partir dela. */
export function StepEntrada({ form, travado }: { form: ParcelamentoForm; travado: boolean }) {
  const { campos } = form;
  const prazoRef = useRef<HTMLInputElement>(null);
  const dataRef = useRef<HTMLInputElement>(null);
  const proximoRef = useRef<HTMLButtonElement>(null);

  // Foco ao entrar: no prazo da entrada se ativa; senão no "Próximo" (Enter segue direto).
  useEffect(() => {
    const t = setTimeout(() => (campos.ativarEntrada ? prazoRef.current?.select() : proximoRef.current?.focus()), 50);
    return () => clearTimeout(t);
  }, [campos.ativarEntrada]);

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="flex flex-col justify-between gap-4">
        <PreviaParcelas previa={form.previa} ativarEntrada={campos.ativarEntrada} />
        <div className="grid grid-cols-2 gap-3">
          <Button type="button" variant="outline" className="h-12" onClick={() => form.setPasso(1)}>
            <ArrowLeft className="h-5 w-5" /> Voltar
          </Button>
          <Button ref={proximoRef} type="button" className="h-12" onClick={() => form.setPasso(3)}>
            <ArrowRight className="h-5 w-5" /> Próximo
          </Button>
        </div>
      </div>

      <div className={cn("space-y-4 rounded-xl border p-4 transition-colors", campos.ativarEntrada ? "border-primary/40 bg-primary/5" : "border-border bg-background/40")}>
        <CaixaMarcar id="parc-ativar-entrada" checked={campos.ativarEntrada} onChange={form.setAtivarEntrada} disabled={travado}>
          <span className="font-semibold">Ativar entrada</span>
        </CaixaMarcar>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="parc-prazo-entrada">Prazo entrada (dias)</Label>
            <Input
              id="parc-prazo-entrada"
              ref={prazoRef}
              type="number"
              min={0}
              value={campos.prazoEntrada}
              disabled={!campos.ativarEntrada}
              onChange={(e) => form.setPrazoEntrada(parseInt(e.target.value, 10) || 0)}
              onKeyDown={(e) => navegar(e, dataRef)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="parc-data-entrada">Data entrada</Label>
            <Input
              id="parc-data-entrada"
              ref={dataRef}
              type="date"
              value={campos.dataEntrada}
              disabled={!campos.ativarEntrada}
              onChange={(e) => form.setDataEntrada(e.target.value)}
              onKeyDown={(e) => navegar(e, proximoRef, prazoRef)}
            />
          </div>
        </div>
        <CaixaMarcar id="parc-prazo-a-partir" checked={campos.prazoAPartirDataEntrada} onChange={form.setPrazoAPartirEntrada} disabled={!campos.ativarEntrada}>
          Prazo das demais parcelas conta a partir da data da entrada
        </CaixaMarcar>
      </div>
    </div>
  );
}
