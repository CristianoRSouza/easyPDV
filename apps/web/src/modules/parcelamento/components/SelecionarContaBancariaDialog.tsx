"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { Building2, CreditCard, Hash, Plus, Trash2, User } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/primitives/alert-dialog";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";
import { ApiError } from "@/shared/http/api-error";
import { cn } from "@/shared/ui/cn";
import { excluirContaCliente, type ContaBancariaCliente } from "../api/parcelamento-api";

interface SelecionarContaBancariaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contas: ContaBancariaCliente[];
  onSelecionar: (conta: ContaBancariaCliente) => void;
  onNovaConta: () => void;
  codigoCliente: string;
  nomeCliente?: string;
}

/**
 * Escolhe, inclui ou exclui a conta de cheque do cliente (porta do legado). ↑/↓ navegam, Enter
 * escolhe; o último item é "Incluir nova conta". Depois de excluir, 1 restante é escolhida e
 * 0 restante vira "nova conta"; senão a lista local é atualizada.
 */
export function SelecionarContaBancariaDialog({ open, onOpenChange, contas, onSelecionar, onNovaConta, codigoCliente, nomeCliente }: SelecionarContaBancariaDialogProps) {
  const [lista, setLista] = useState(contas);
  const [foco, setFoco] = useState(0);
  const [excluindo, setExcluindo] = useState<ContaBancariaCliente | null>(null);
  const refs = useRef<Array<HTMLElement | null>>([]);

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicia a cada abertura
      setLista(contas);
      setFoco(0);
    }
  }, [open, contas]);

  useEffect(() => {
    refs.current[foco]?.scrollIntoView({ block: "nearest" });
  }, [foco]);

  const escolher = (conta: ContaBancariaCliente) => {
    onSelecionar(conta);
    onOpenChange(false);
  };
  const nova = () => {
    onNovaConta();
    onOpenChange(false);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (excluindo) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFoco((f) => Math.min(f + 1, lista.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFoco((f) => Math.max(f - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const conta = lista[foco];
      if (conta) escolher(conta);
      else nova();
    }
  };

  const confirmarExclusao = async () => {
    const conta = excluindo;
    setExcluindo(null);
    if (!conta?.str_codigoconta) return;
    try {
      const r = await excluirContaCliente(conta.str_codigoconta);
      if (!r?.success) {
        toast.error(r?.msgerro || "Erro ao excluir conta bancária.");
        return;
      }
      toast.success("Conta bancária excluída com sucesso.");
      const restantes = lista.filter((c) => c.str_codigoconta !== conta.str_codigoconta);
      if (restantes.length === 1) escolher(restantes[0]!);
      else if (restantes.length === 0) nova();
      else {
        setLista(restantes);
        setFoco(0);
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return;
      toast.error(e instanceof Error ? e.message : "Erro ao excluir conta bancária.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" onKeyDown={onKeyDown}>
        <div>
          <DialogTitle className="font-heading text-xl">Selecionar conta bancária</DialogTitle>
          <DialogDescription>Escolha uma conta existente ou adicione uma nova conta bancária</DialogDescription>
        </div>

        {(codigoCliente || nomeCliente) && (
          <div className="flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3">
            <User className="h-5 w-5 text-primary" />
            <div className="text-sm">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Cliente</p>
              <p className="font-semibold">{[codigoCliente, nomeCliente].filter(Boolean).join(" - ")}</p>
            </div>
          </div>
        )}

        <div className="max-h-[50vh] space-y-2 overflow-y-auto pr-1" role="listbox" aria-label="Contas bancárias">
          {lista.map((conta, i) => (
            <div
              key={conta.codigo_contabanco}
              ref={(el) => {
                refs.current[i] = el;
              }}
              role="option"
              aria-selected={foco === i}
              className={cn(
                "flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3 transition-colors",
                foco === i ? "border-primary/60 bg-primary/10 ring-2 ring-primary/40" : "border-border hover:border-primary/40 hover:bg-primary/5",
              )}
              onClick={() => escolher(conta)}
              onMouseEnter={() => setFoco(i)}
            >
              <div className="min-w-0 space-y-2">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-primary" />
                  <span className="font-semibold">
                    {conta.str_codigobanco} - {conta.str_nomebanco}
                  </span>
                  {conta.str_codigoconta && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Hash className="h-3 w-3" /> {conta.str_codigoconta}
                    </span>
                  )}
                </div>
                <div className="flex gap-6 text-sm">
                  <span className="flex items-center gap-1.5">
                    <CreditCard className="h-3.5 w-3.5 text-muted-foreground" /> Agência {conta.str_agencia}-{conta.str_agencia_digito}-{conta.str_c1}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Hash className="h-3.5 w-3.5 text-muted-foreground" /> Conta {conta.str_conta}-{conta.str_conta_digito}
                  </span>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                aria-label={`Excluir conta ${conta.str_codigoconta ?? conta.codigo_contabanco}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setExcluindo(conta);
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>

        <Button
          ref={(el) => {
            refs.current[lista.length] = el;
          }}
          type="button"
          variant="outline"
          className={cn("h-12 w-full", foco === lista.length && "ring-2 ring-primary/50")}
          onClick={nova}
        >
          <Plus className="h-4 w-4" /> Incluir nova conta bancária
        </Button>

        <AlertDialog open={!!excluindo} onOpenChange={(v) => !v && setExcluindo(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Confirmar exclusão</AlertDialogTitle>
              <AlertDialogDescription>
                Tem certeza que deseja excluir a conta {excluindo?.str_codigobanco} - {excluindo?.str_nomebanco}, agência {excluindo?.str_agencia}, conta {excluindo?.str_conta}-{excluindo?.str_conta_digito}?
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => void confirmarExclusao()}>
                Excluir conta
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
