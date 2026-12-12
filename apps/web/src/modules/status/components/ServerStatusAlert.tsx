"use client";

import { RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { cn } from "@/shared/ui/cn";
import { useServerStatus } from "../hooks/use-server-status";

/** Faixa "servidor indisponível" com nova tentativa. Some enquanto online ou na 1ª verificação. */
export function ServerStatusAlert() {
  const { data, isLoading, isFetching, refetch } = useServerStatus();
  if (isLoading || !data || data.online) return null;

  return (
    <div role="alert" className="flex items-center justify-between gap-4 border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-destructive">
      <div className="flex items-center gap-3">
        <WifiOff className="h-5 w-5 shrink-0" />
        <div>
          <p className="text-sm font-medium">Servidor do PDV indisponível</p>
          <p className="text-xs opacity-80">Não foi possível conectar à API do PDV. Verifique se o serviço está em execução.</p>
        </div>
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={() => void refetch()}
        disabled={isFetching}
        className="border-destructive/50 bg-transparent text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        <RefreshCw className={cn("mr-2 h-4 w-4", isFetching && "animate-spin")} />
        {isFetching ? "Verificando…" : "Tentar novamente"}
      </Button>
    </div>
  );
}
