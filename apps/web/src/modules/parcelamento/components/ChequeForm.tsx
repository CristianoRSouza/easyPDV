"use client";

import { useRef, type KeyboardEvent, type RefObject } from "react";
import { Edit2, Plus, RefreshCw } from "lucide-react";
import { classeSelectNativo } from "@/modules/delivery/components/UfCidadeSelect";
import { Button } from "@/shared/ui/primitives/button";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { cn } from "@/shared/ui/cn";
import type { Banco } from "../api/parcelamento-api";
import type { ContaCheque } from "../hooks/use-conta-cheque";
import { navegar } from "./campos";

interface ChequeFormProps {
  cheque: ContaCheque;
  bancos: Banco[];
  carregandoBancos: boolean;
  onTrocarConta: () => void;
  /** Para onde o Enter do nº do cheque leva (botão Confirmar). */
  confirmarRef: RefObject<HTMLButtonElement | null>;
  numeroRef: RefObject<HTMLInputElement | null>;
}

const ROTULO_MODO = { inserindo: "Inserindo", editando: "Editando", selecionado: "Selecionado" } as const;
const COR_MODO = { inserindo: "bg-info/15 text-info", editando: "bg-warning/15 text-warning", selecionado: "bg-success/15 text-success" } as const;

/** Dados do cheque (formas 2 e 3). D, C1, C2 e C3 são calculados ao sair de cada campo. */
export function ChequeForm({ cheque, bancos, carregandoBancos, onTrocarConta, confirmarRef, numeroRef }: ChequeFormProps) {
  const { dados, modo, contaTravada } = cheque;
  const bancoRef = useRef<HTMLSelectElement>(null);
  const compRef = useRef<HTMLInputElement>(null);
  const agenciaRef = useRef<HTMLInputElement>(null);
  const contaRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-3 rounded-xl border border-border bg-background/40 p-4" aria-label="Dados do cheque" role="group">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label className="font-semibold">Dados do cheque</Label>
        <div className="flex items-center gap-1.5">
          <span className={cn("rounded px-2 py-1 text-xs font-semibold", COR_MODO[modo])}>{ROTULO_MODO[modo]}</span>
          {cheque.strCodigoConta && <span className="text-xs text-muted-foreground">{cheque.strCodigoConta}</span>}
          {cheque.strCodigoConta && (
            <Button type="button" size="icon" variant={modo === "editando" ? "default" : "outline"} className="h-7 w-7" title={modo === "editando" ? "Cancelar edição" : "Editar conta"} onClick={cheque.alternarEdicao}>
              <Edit2 className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button type="button" size="icon" variant="outline" className="h-7 w-7" title="Incluir nova conta" aria-label="Incluir nova conta" onClick={cheque.novaConta}>
            <Plus className="h-3.5 w-3.5" />
          </Button>
          <Button type="button" size="icon" variant="outline" className="h-7 w-7" title="Trocar conta" aria-label="Trocar conta" onClick={onTrocarConta}>
            <RefreshCw className={cn("h-3.5 w-3.5", cheque.carregando && "animate-spin")} />
          </Button>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="cheque-banco">Banco</Label>
        <select
          id="cheque-banco"
          ref={bancoRef}
          className={classeSelectNativo}
          value={dados.banco}
          disabled={carregandoBancos || contaTravada}
          onChange={(e) => cheque.setBanco(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && navegar(e, compRef)}
        >
          <option value="">{carregandoBancos ? "Carregando..." : "Selecione o banco"}</option>
          {bancos.map((b) => (
            <option key={b.str_codigobanco} value={b.str_codigobanco}>
              {b.str_codigobanco} - {b.str_nomebanco}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-[5rem_1fr_3.5rem_3.5rem] gap-2">
        <Campo id="cheque-comp" rotulo="Comp" refInput={compRef} valor={dados.comp} placeholder="018" max={3} disabled={contaTravada} onChange={cheque.setComp} onKeyDown={(e) => navegar(e, agenciaRef, bancoRef, true)} />
        <Campo id="cheque-agencia" rotulo="Agência" refInput={agenciaRef} valor={dados.agencia} placeholder="0000" max={4} disabled={contaTravada} onChange={cheque.setAgencia} onBlur={cheque.sairAgencia} onKeyDown={(e) => navegar(e, contaRef, compRef, true)} />
        <Campo id="cheque-agencia-d" rotulo="D" valor={dados.agenciaD} disabled />
        <Campo id="cheque-c1" rotulo="C1" valor={dados.c1} disabled />
      </div>
      <div className="grid grid-cols-[1fr_3.5rem_8rem_3.5rem] gap-2">
        <Campo id="cheque-conta" rotulo="Conta" refInput={contaRef} valor={dados.conta} placeholder="0000000000" max={10} disabled={contaTravada} onChange={cheque.setConta} onBlur={cheque.sairConta} onKeyDown={(e) => navegar(e, numeroRef, agenciaRef, true)} />
        <Campo id="cheque-c2" rotulo="C2" valor={dados.c2} disabled />
        <Campo id="cheque-numero" rotulo="Nº cheque" refInput={numeroRef} valor={dados.numero} placeholder="000000" max={6} onChange={cheque.setNumero} onBlur={cheque.sairNumero} onKeyDown={(e) => navegar(e, confirmarRef, contaRef, true)} />
        <Campo id="cheque-c3" rotulo="C3" valor={dados.c3} disabled />
      </div>
    </div>
  );
}

interface CampoProps {
  id: string;
  rotulo: string;
  valor: string;
  refInput?: RefObject<HTMLInputElement | null>;
  placeholder?: string;
  max?: number;
  disabled?: boolean;
  onChange?: (v: string) => void;
  onBlur?: () => void;
  onKeyDown?: (e: KeyboardEvent) => void;
}

function Campo({ id, rotulo, valor, refInput, placeholder, max, disabled, onChange, onBlur, onKeyDown }: CampoProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs">
        {rotulo}
      </Label>
      <Input
        id={id}
        ref={refInput}
        inputMode="numeric"
        value={valor}
        placeholder={placeholder}
        maxLength={max}
        disabled={disabled}
        readOnly={!onChange}
        className="font-mono"
        onChange={(e) => onChange?.(e.target.value)}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}
