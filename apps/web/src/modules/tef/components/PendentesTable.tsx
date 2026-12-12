"use client";

import { Check, Eye, Printer, Undo2 } from "lucide-react";
import type { ChargeAgenteTef } from "@easypdv/shared";
import { Button } from "@/shared/ui/primitives/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/primitives/table";
import { formatCentavos } from "@/shared/format";
import { nsuDaTransacao } from "../lib/nsu";

interface PendentesTableProps {
  pendentes: ChargeAgenteTef[];
  desabilitado?: boolean;
  onConfirmar: (t: ChargeAgenteTef) => void;
  onDesfazer: (t: ChargeAgenteTef) => void;
  onVerComprovante?: (t: ChargeAgenteTef) => void;
  onReimprimir?: (t: ChargeAgenteTef) => void;
}

function dataHora(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

const tipo = (t: ChargeAgenteTef) =>
  t.paymentType === "Debit" ? "Débito" : t.paymentType === "Credit" ? ((t.installmentNumber ?? 1) > 1 ? `Crédito ${t.installmentNumber}x` : "Crédito") : (t.paymentType ?? "—");

/** Transações pendentes do agente, com as ações por linha (TEFAdminDialog.tsx:1048-1171). */
export function PendentesTable({ pendentes, desabilitado, onConfirmar, onDesfazer, onVerComprovante, onReimprimir }: PendentesTableProps) {
  if (!pendentes.length) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Nenhuma transação pendente.</p>;
  }
  return (
    <div className="max-h-[320px] overflow-auto rounded-xl border border-border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>NSU</TableHead>
            <TableHead>Data/Hora</TableHead>
            <TableHead>Bandeira</TableHead>
            <TableHead>Tipo</TableHead>
            <TableHead>Cartão</TableHead>
            <TableHead className="text-right">Valor</TableHead>
            <TableHead className="text-right">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pendentes.map((t, i) => {
            const nsu = nsuDaTransacao(t);
            return (
              <TableRow key={`${nsu}-${t.transactionId ?? i}`} data-testid={`pendente-${nsu}`}>
                <TableCell className="font-mono">{nsu || "—"}</TableCell>
                <TableCell className="whitespace-nowrap">{dataHora(t.creationDateTime)}</TableCell>
                <TableCell>{t.brand ?? "—"}</TableCell>
                <TableCell>{tipo(t)}</TableCell>
                <TableCell className="font-mono">{t.cardNumber ?? "—"}</TableCell>
                <TableCell className="text-right font-semibold">R$ {formatCentavos(t.amount ?? 0)}</TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button type="button" size="sm" variant="outline" className="gap-1 border-success/40 text-success hover:bg-success/15" disabled={desabilitado} onClick={() => onConfirmar(t)} aria-label={`Confirmar ${nsu}`}>
                      <Check className="h-4 w-4" /> Confirmar
                    </Button>
                    <Button type="button" size="sm" variant="outline" className="gap-1 border-destructive/40 text-destructive hover:bg-destructive/15" disabled={desabilitado} onClick={() => onDesfazer(t)} aria-label={`Desfazer ${nsu}`}>
                      <Undo2 className="h-4 w-4" /> Desfazer
                    </Button>
                    {onVerComprovante && (
                      <Button type="button" size="icon" variant="ghost" disabled={desabilitado} onClick={() => onVerComprovante(t)} aria-label={`Ver comprovante ${nsu}`}>
                        <Eye className="h-4 w-4" />
                      </Button>
                    )}
                    {onReimprimir && (
                      <Button type="button" size="icon" variant="ghost" disabled={desabilitado} onClick={() => onReimprimir(t)} aria-label={`Reimprimir ${nsu}`}>
                        <Printer className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
