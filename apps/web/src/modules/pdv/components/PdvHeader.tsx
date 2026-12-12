"use client";

import type { ReactNode } from "react";
import { Calendar, Clock, Hash, Monitor, Receipt, User, Wifi, WifiOff } from "lucide-react";
import { SidebarTrigger } from "@/shared/ui/primitives/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/primitives/tooltip";
import { cn } from "@/shared/ui/cn";
import { formatCNPJ, pad6 } from "@/shared/format";
import { useLoja } from "@/modules/loja/hooks/use-loja";
import { useSessao } from "@/modules/sessao/hooks/use-sessao";
import { useServerStatus } from "@/modules/status/hooks/use-server-status";
import { useCaixaStatus, useDadosAbertura } from "@/modules/caixa/hooks/use-caixa";
import { useVenda } from "@/modules/venda/hooks/venda-context";
import { useRelogio } from "./Relogio";

function Chip({ icon: Icon, rotulo, children, className }: { icon: typeof Hash; rotulo: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2 rounded-lg border border-border bg-card/60 px-2.5 py-1", className)}>
      <Icon className="h-3.5 w-3.5 text-primary" />
      <div className="leading-tight">
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{rotulo}</p>
        <p className="text-sm font-semibold">{children}</p>
      </div>
    </div>
  );
}

/**
 * Cabeçalho do PDV (porta do `Header.tsx` legado): status do servidor, loja (razão social e
 * CNPJ), controle do caixa, data/hora, terminal e operador.
 */
export function PdvHeader() {
  const { data: loja, isError: lojaErro } = useLoja();
  const { data: operador } = useSessao();
  const { data: status } = useServerStatus();
  const { data: caixa } = useCaixaStatus();
  const controle = caixa?.aberto ? caixa.n_controlecaixa : undefined;
  const aberto = controle !== undefined;
  const { data: dadosAbertura } = useDadosAbertura(aberto, controle);
  const dadosCaixa = dadosAbertura?.success ? dadosAbertura : null;
  const { data, hora } = useRelogio();
  const { vendaAberta } = useVenda();
  const online = status?.online ?? true;

  const terminal = dadosCaixa?.terminal
    ? `${dadosCaixa.terminal.codigo} - ${dadosCaixa.terminal.nome}`
    : operador?.codigoTerminal != null
      ? String(operador.codigoTerminal)
      : "—";

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-card/50 px-3 backdrop-blur-sm">
      <SidebarTrigger />
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            className={cn("flex h-8 w-8 items-center justify-center rounded-full", online ? "bg-success/15" : "bg-destructive/15")}
            aria-label={online ? "Servidor conectado" : "Servidor desconectado"}
            role="status"
          >
            {online ? <Wifi className="h-4 w-4 text-success" /> : <WifiOff className="h-4 w-4 text-destructive" />}
          </div>
        </TooltipTrigger>
        <TooltipContent>{online ? "Servidor conectado" : "Servidor desconectado"}</TooltipContent>
      </Tooltip>

      <div className="hidden min-w-0 flex-1 grid-cols-2 gap-4 px-2 md:grid">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Razão social</p>
          <p className="truncate text-sm font-medium">{loja?.razaoSocial ?? (lojaErro ? "Loja não encontrada" : "…")}</p>
        </div>
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">CNPJ</p>
          <p className="truncate text-sm font-medium">{loja ? formatCNPJ(loja.cnpj) : "…"}</p>
        </div>
      </div>
      <div className="flex-1 md:hidden" />

      <div className="flex items-center gap-2">
        {controle !== undefined && (
          <Chip icon={Hash} rotulo="Controle caixa">
            {pad6(controle)}
          </Chip>
        )}
        {vendaAberta && (
          <Chip icon={Receipt} rotulo="Venda">
            {pad6(vendaAberta.n_codigocupom)}
          </Chip>
        )}
        <Chip icon={Calendar} rotulo="Data" className="hidden lg:flex">
          {data}
        </Chip>
        <Chip icon={Clock} rotulo="Horário" className="hidden min-w-[104px] lg:flex">
          <span className="font-mono">{hora}</span>
        </Chip>
        <Chip icon={Monitor} rotulo="Terminal">
          {terminal}
        </Chip>
        <Chip icon={User} rotulo="Operador" className="hidden sm:flex">
          {operador ? `${operador.codigoOperador} - ${operador.nomeOperador}` : "…"}
        </Chip>
      </div>
    </header>
  );
}
