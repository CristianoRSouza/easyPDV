"use client";

import type { ChargeAgenteTef } from "@easypdv/shared";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/primitives/alert-dialog";
import { Button } from "@/shared/ui/primitives/button";
import { formatCentavos } from "@/shared/format";
import type { AcaoPendente } from "../hooks/use-tef-pendentes";
import { nsuDaTransacao } from "../lib/nsu";

interface Props {
  acao: { tipo: AcaoPendente; transacao: ChargeAgenteTef } | null;
  onCancelar: () => void;
  onConfirmar: () => void;
}

/** Confirmação antes de confirmar/desfazer uma pendente (TEFAdminDialog.tsx:1228-1346). */
export function ConfirmarAcaoPendenteAlert({ acao, onCancelar, onConfirmar }: Props) {
  const desfazer = acao?.tipo === "desfazer";
  return (
    <AlertDialog open={!!acao} onOpenChange={(o) => !o && onCancelar()}>
      <AlertDialogContent className="border-border bg-card">
        <AlertDialogHeader>
          <AlertDialogTitle>{desfazer ? "Desfazer transação?" : "Confirmar transação?"}</AlertDialogTitle>
          <AlertDialogDescription>
            NSU {nsuDaTransacao(acao?.transacao)} · R$ {formatCentavos(acao?.transacao.amount ?? 0)} · {acao?.transacao.brand ?? ""}
            <br />
            {desfazer
              ? "O valor NÃO será cobrado do cliente (a transação é desfeita no pinpad)."
              : "O valor SERÁ cobrado do cliente. Confirme só se o pagamento já estiver registrado numa venda."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Voltar</AlertDialogCancel>
          <Button type="button" variant={desfazer ? "destructive" : "default"} onClick={onConfirmar}>
            {desfazer ? "Sim, desfazer" : "Sim, confirmar"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
