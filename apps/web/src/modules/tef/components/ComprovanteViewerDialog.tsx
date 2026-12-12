"use client";

import { useState } from "react";
import type { ChargeAgenteTef } from "@easypdv/shared";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";
import { cn } from "@/shared/ui/cn";
import { nsuDaTransacao } from "../lib/nsu";

interface Props {
  transacao: ChargeAgenteTef | null;
  onFechar: () => void;
}

/** Comprovante (via do estabelecimento ou do cliente) de uma transação do agente. */
export function ComprovanteViewerDialog({ transacao, onFechar }: Props) {
  const [via, setVia] = useState<"loja" | "cliente">("loja");
  const linhas = (via === "loja" ? transacao?.merchantReceipt : transacao?.cardholderReceipt) ?? transacao?.merchantReceipt ?? transacao?.cardholderReceipt ?? [];
  return (
    <Dialog open={!!transacao} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-md border-border bg-card">
        <DialogTitle className="font-heading">Comprovante TEF</DialogTitle>
        <DialogDescription>NSU {nsuDaTransacao(transacao)}</DialogDescription>
        <div className="flex gap-2">
          {(["loja", "cliente"] as const).map((v) => (
            <Button key={v} type="button" size="sm" variant={via === v ? "default" : "outline"} onClick={() => setVia(v)}>
              {v === "loja" ? "Via do estabelecimento" : "Via do cliente"}
            </Button>
          ))}
        </div>
        <pre className={cn("max-h-[400px] overflow-auto whitespace-pre rounded-lg border border-border bg-background p-4 font-mono text-xs leading-relaxed")}>
          {linhas.length ? linhas.join("\n") : "Comprovante não disponível."}
        </pre>
        <Button type="button" variant="outline" onClick={onFechar}>
          Fechar
        </Button>
      </DialogContent>
    </Dialog>
  );
}
