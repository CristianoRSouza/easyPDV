"use client";

import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { CaixaFechado } from "@/modules/caixa/components/CaixaFechado";
import { useCaixaStatus } from "@/modules/caixa/hooks/use-caixa";
import { useAcaoMenuTefAdmin } from "@/modules/tef";
import { TelaVenda } from "./TelaVenda";

/** Tela principal: caixa fechado → `CaixaFechado`; aberto → `TelaVenda` (itens ↔ checkout). */
export function FrenteDeCaixa() {
  // "Administrativo TEF" (WEB-3) fica fora do gate do caixa, como no legado.
  const tefAdmin = useAcaoMenuTefAdmin();
  return (
    <>
      {tefAdmin}
      <ConteudoFrente />
    </>
  );
}

function ConteudoFrente() {
  const { data: caixa, isLoading, isError, error, refetch, isFetching } = useCaixaStatus();

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center" aria-label="Verificando o caixa">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <AlertTriangle className="h-10 w-10 text-warning" />
        <p className="font-heading text-lg font-semibold">Não foi possível verificar o caixa</p>
        <p className="max-w-md text-sm text-muted-foreground">{error instanceof Error ? error.message : "Erro desconhecido."}</p>
        <Button variant="outline" onClick={() => void refetch()} disabled={isFetching}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  if (!caixa?.aberto) return <CaixaFechado />;

  return <TelaVenda key={caixa.n_controlecaixa} nControleCaixa={caixa.n_controlecaixa} />;
}
