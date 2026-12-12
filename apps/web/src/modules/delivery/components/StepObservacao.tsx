"use client";

import { useEffect, useRef } from "react";
import { Label } from "@/shared/ui/primitives/label";
import { Textarea } from "@/shared/ui/primitives/textarea";
import { NavegacaoPasso } from "./DeliveryStepper";

interface StepObservacaoProps {
  observacao: string;
  onObservacao: (v: string) => void;
  processando?: boolean;
  onVoltar: () => void;
  onConfirmar: () => void;
}

/** Último passo: observação livre. Enter quebra linha; Ctrl+Enter confirma. */
export function StepObservacao({ observacao, onObservacao, processando, onVoltar, onConfirmar }: StepObservacaoProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="delivery-observacao">Observação</Label>
        <Textarea
          id="delivery-observacao"
          ref={ref}
          value={observacao}
          maxLength={500}
          placeholder="Observações sobre a entrega..."
          className="h-32 resize-none text-base"
          onChange={(e) => onObservacao(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              onConfirmar();
            }
          }}
        />
      </div>
      <NavegacaoPasso onVoltar={onVoltar} onAvancar={onConfirmar} confirmar rotuloAvancar="Confirmar" carregando={processando} />
    </div>
  );
}
