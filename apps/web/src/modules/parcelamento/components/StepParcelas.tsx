"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { ArrowLeft, Check, Loader2, Search, User, X } from "lucide-react";
import { classeSelectNativo } from "@/modules/delivery/components/UfCidadeSelect";
import { Button } from "@/shared/ui/primitives/button";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { cn } from "@/shared/ui/cn";
import type { ContaBancariaEmpresa } from "../api/parcelamento-api";
import type { DonoCheque } from "../hooks/use-conta-cheque";
import type { ParcelamentoForm } from "../hooks/use-parcelamento-form";
import { podeManterMesmoDia } from "../lib/prazo-datas";
import { CaixaMarcar, navegar } from "./campos";
import { PreviaParcelas } from "./PreviaParcelas";

interface StepParcelasProps {
  form: ParcelamentoForm;
  /** `ativa_forma_cad`: trava a quantidade de parcelas (e a entrada). */
  travado: boolean;
  contaObrigatoria: boolean;
  contasEmpresa: ContaBancariaEmpresa[];
  carregandoContas: boolean;
  verificando: boolean;
  podeConfirmar: boolean;
  onConfirmar: () => void;
  /** Forma 3: dono do cheque. */
  dono?: { valor: DonoCheque | null; onBuscar: () => void; onLimpar: () => void };
  /** Formulário do cheque (formas 2 e 3). */
  cheque?: ReactNode;
  confirmarRef: RefObject<HTMLButtonElement | null>;
  /** Campo para onde o Enter da data leva quando há cheque. */
  numeroChequeRef?: RefObject<HTMLInputElement | null>;
}

/** Passo 3: quantidade, prazo ↔ 1º vencimento, conta da empresa, mesmo dia do mês e cheque. */
export function StepParcelas(p: StepParcelasProps) {
  const { form, travado } = p;
  const { campos } = form;
  const qtdeRef = useRef<HTMLInputElement>(null);
  const prazoRef = useRef<HTMLInputElement>(null);
  const dataRef = useRef<HTMLInputElement>(null);
  const contaRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    const t = setTimeout(() => (travado ? prazoRef.current?.select() : qtdeRef.current?.select()), 50);
    return () => clearTimeout(t);
  }, [travado]);

  const depoisDaData = p.contaObrigatoria ? contaRef : p.numeroChequeRef ?? p.confirmarRef;

  return (
    <div className="grid gap-6 md:grid-cols-[2fr_3fr]">
      <div className="flex flex-col justify-between gap-4">
        <PreviaParcelas previa={form.previa} ativarEntrada={campos.ativarEntrada} />
        <div className="grid grid-cols-2 gap-3">
          <Button type="button" variant="outline" className="h-12" onClick={() => form.setPasso(2)}>
            <ArrowLeft className="h-5 w-5" /> Voltar
          </Button>
          <Button ref={p.confirmarRef} type="button" className="h-12 bg-success text-success-foreground hover:bg-success/90" disabled={!p.podeConfirmar || p.verificando} onClick={p.onConfirmar}>
            {p.verificando ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />}
            {p.verificando ? "Verificando..." : "Confirmar"}
          </Button>
        </div>
      </div>

      <div className="max-h-[52vh] space-y-4 overflow-y-auto pr-1">
        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="parc-qtde">Qtde parcelas</Label>
            <Input id="parc-qtde" ref={qtdeRef} type="number" min={1} max={99} value={campos.qtdeParcelas} disabled={travado} onChange={(e) => form.setQtdeParcelas(parseInt(e.target.value, 10))} onFocus={(e) => e.target.select()} onKeyDown={(e) => navegar(e, prazoRef)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="parc-prazo">Prazo (dias)</Label>
            <Input id="parc-prazo" ref={prazoRef} type="number" min={1} max={365} value={campos.prazo} onChange={(e) => form.setPrazo(parseInt(e.target.value, 10))} onFocus={(e) => e.target.select()} onKeyDown={(e) => navegar(e, dataRef, qtdeRef)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="parc-vencimento">1º vencimento</Label>
            <Input id="parc-vencimento" ref={dataRef} type="date" value={campos.dataPrimeiroVencimento} onChange={(e) => form.setDataPrimeiroVencimento(e.target.value)} onKeyDown={(e) => navegar(e, depoisDaData, prazoRef)} />
          </div>
        </div>

        {p.contaObrigatoria && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="parc-conta-empresa">Conta bancária *</Label>
              {!campos.contaEmpresa && <span className="text-xs font-medium text-destructive">Obrigatório</span>}
            </div>
            <select
              id="parc-conta-empresa"
              ref={contaRef}
              className={cn(classeSelectNativo, !campos.contaEmpresa && "border-destructive/60")}
              value={campos.contaEmpresa}
              disabled={p.carregandoContas}
              onChange={(e) => form.setContaEmpresa(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && navegar(e, p.confirmarRef)}
            >
              <option value="">{p.carregandoContas ? "Carregando contas..." : "Selecione a conta bancária"}</option>
              {p.contasEmpresa.map((c) => (
                <option key={c.codigo_contabanco} value={String(c.codigo_contabanco)}>
                  {c.descricao_completa}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* O legado só mostrava a opção na forma 4 e mandava sempre true; aqui vale para todas, com prazo 30. */}
        <CaixaMarcar id="parc-mesmo-dia" checked={campos.manterMesmoDiaMes} onChange={form.setManterMesmoDiaMes} disabled={!podeManterMesmoDia(campos.prazo)}>
          Manter sempre o mesmo dia do mês
        </CaixaMarcar>

        {p.dono && <DonoChequeCard {...p.dono} />}
        {p.cheque}
      </div>
    </div>
  );
}

function DonoChequeCard({ valor, onBuscar, onLimpar }: { valor: DonoCheque | null; onBuscar: () => void; onLimpar: () => void }) {
  return (
    <div className="space-y-2 rounded-xl border border-border bg-background/40 p-4">
      <div className="flex items-center justify-between">
        <Label className="flex items-center gap-2 font-semibold">
          <User className="h-4 w-4 text-primary" /> Cliente dono do cheque
        </Label>
        <Button type="button" size="sm" variant="outline" onClick={onBuscar}>
          <Search className="h-4 w-4" /> {valor ? "Trocar" : "Buscar"}
        </Button>
      </div>
      {valor ? (
        <div className="flex items-start justify-between rounded-lg border border-primary/30 bg-primary/5 p-3">
          <div className="min-w-0 text-sm">
            <p className="truncate font-semibold">{valor.nome}</p>
            {valor.documento && <p className="text-muted-foreground">{valor.documento}</p>}
            <p className="text-xs text-muted-foreground">Código: {valor.codigo}</p>
          </div>
          <Button type="button" size="icon" variant="ghost" className="h-7 w-7" aria-label="Remover dono do cheque" onClick={onLimpar}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Nenhum cliente selecionado</p>
      )}
    </div>
  );
}
