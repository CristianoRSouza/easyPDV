"use client";

import { Clock, Hash, User, UtensilsCrossed } from "lucide-react";
import type { ComandaPdv } from "@easypdv/shared";
import { formatReais } from "@/shared/format";

/** Minutos → "1h 05m" / "45m". */
export function formatarTempo(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = Math.round(minutos % 60);
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}

/** Porta do `CommandCard.tsx`: comanda, mesa, cliente, tempo aberto e total. */
export function CartaoComanda({ comanda, onClick }: { comanda: ComandaPdv; onClick: (c: ComandaPdv) => void }) {
  return (
    <button
      type="button"
      onClick={() => onClick(comanda)}
      aria-label={`Comanda ${comanda.numeroComanda}`}
      className="w-full space-y-2 rounded-xl border border-border bg-card p-3 text-left text-sm transition-colors hover:border-primary/50 hover:bg-primary/5"
    >
      <div className="flex items-center gap-2">
        <Hash className="h-4 w-4 text-primary" />
        <span className="font-semibold">{comanda.numeroComanda}</span>
      </div>
      <div className="flex items-center gap-2">
        <UtensilsCrossed className="h-4 w-4 text-primary" />
        <span>{comanda.numeroMesa || "Balcão"}</span>
      </div>
      <div className="flex items-center gap-2">
        <User className="h-4 w-4 text-primary" />
        <span className="line-clamp-1">{comanda.nomeCliente || "—"}</span>
      </div>
      <div className="flex items-center gap-2">
        <Clock className="h-4 w-4 text-primary" />
        <span>{formatarTempo(comanda.tempoAberto)}</span>
      </div>
      <div className="border-t border-border pt-2 font-bold text-primary">R$ {formatReais(comanda.valorTotal)}</div>
    </button>
  );
}
