"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { Check, Clock, DollarSign, Hash, Loader2, Monitor, User, Wallet, X } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";
import { TecladoNumerico } from "@/shared/ui/TecladoNumerico";
import { formatCentavos, formatReais } from "@/shared/format";
import { ApiError } from "@/shared/http/api-error";
import { useSessao } from "@/modules/sessao/hooks/use-sessao";
import { useAbrirCaixa, useDadosAbertura } from "../hooks/use-caixa";

/** Mesmo teto do legado: R$ 999.999,99 digitados em centavos. */
const MAX_CENTAVOS = 99_999_999;

interface AbrirCaixaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

/**
 * Porta do `AbrirCaixaDialog.tsx` legado: mostra terminal, data/hora do servidor, próximo
 * controle e saldo anterior (`GET /caixa/abertura`); o operador digita o reforço inicial em
 * centavos (toque ou teclado físico) e confirma (`POST /caixa/abertura`).
 */
export function AbrirCaixaDialog({ open, onOpenChange, onSuccess }: AbrirCaixaDialogProps) {
  const { data: operador } = useSessao();
  const dados = useDadosAbertura(open);
  const abrir = useAbrirCaixa();
  const [reforco, setReforco] = useState(0);

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicia o valor a cada abertura, como o legado
      setReforco(0);
    }
  }, [open]);

  useEffect(() => {
    if (dados.isError) toast.error("Erro ao carregar dados de abertura do caixa.");
  }, [dados.isError]);

  const digitar = (tecla: string) =>
    setReforco((atual) => {
      const novo = Number(`${atual}${tecla}`);
      return novo <= MAX_CENTAVOS ? novo : atual;
    });
  const apagar = () => setReforco((atual) => Math.floor(atual / 10));
  const limpar = () => setReforco(0);

  const confirmar = async () => {
    if (abrir.isPending) return;
    if (!operador) {
      toast.error("Sessão expirada. Faça login novamente.");
      return;
    }
    try {
      const resposta = await abrir.mutateAsync({ codigoOperador: operador.codigoOperador, suprimentoInicial: reforco / 100 });
      if (resposta?.success) {
        toast.success("Caixa aberto com sucesso!");
        setReforco(0);
        onOpenChange(false);
        onSuccess?.();
      } else {
        toast.error(resposta?.erro || "Erro ao abrir o caixa.");
      }
    } catch (error) {
      // 401 já levou ao login pelo listener global.
      if (error instanceof ApiError && error.status === 401) return;
      toast.error(error instanceof ApiError ? error.message : "Erro ao abrir o caixa.");
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (/^[0-9]$/.test(event.key)) {
      event.preventDefault();
      digitar(event.key);
    } else if (event.key === "Backspace") {
      event.preventDefault();
      apagar();
    } else if (event.key === "Delete") {
      event.preventDefault();
      limpar();
    } else if (event.key === "Enter") {
      event.preventDefault();
      void confirmar();
    }
  };

  const info = dados.data?.success ? dados.data : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl gap-0 overflow-hidden border-border bg-card p-0" onKeyDown={onKeyDown}>
        <div className="flex items-start justify-between border-b border-border bg-gradient-to-r from-primary/10 to-transparent px-6 pb-4 pt-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/15">
              <DollarSign className="h-6 w-6 text-primary" />
            </div>
            <div>
              <DialogTitle className="font-heading text-xl">Abertura de caixa</DialogTitle>
              <DialogDescription>Registrar abertura do terminal</DialogDescription>
            </div>
          </div>
          {info && (
            <div className="pr-6 text-right">
              <div className="text-xs uppercase tracking-wider text-muted-foreground">Saldo anterior</div>
              <div className="font-heading text-3xl font-bold text-primary">R$ {formatReais(info.saldoAnterior ?? 0)}</div>
            </div>
          )}
        </div>

        {dados.isLoading ? (
          <div className="flex items-center justify-center py-16" aria-label="Carregando dados de abertura">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
          </div>
        ) : info ? (
          <div className="space-y-4 p-6">
            <div className="grid grid-cols-2 gap-4 rounded-xl border border-border bg-background/40 p-4 text-center md:grid-cols-4">
              <InfoItem icon={Monitor} rotulo="Terminal" valor={info.terminal ? `${info.terminal.codigo} - ${info.terminal.nome}` : "—"} />
              <InfoItem icon={Clock} rotulo="Data/Hora" valor={info.dataHoraServidor ?? "—"} />
              <InfoItem icon={Hash} rotulo="Nº controle" valor={String(info.proximoControleCaixa ?? "—")} />
              <InfoItem icon={User} rotulo="Operador" valor={operador ? `${operador.codigoOperador} - ${operador.nomeOperador}` : "—"} />
            </div>

            <div className="grid gap-6 rounded-xl border border-border bg-background/40 p-6 md:grid-cols-2">
              <div className="flex flex-col items-center justify-center">
                <span className="mb-3 flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <Wallet className="h-4 w-4" /> Reforço de caixa
                </span>
                <div className="w-full rounded-xl border border-primary/30 bg-background p-4 text-center shadow-inner" aria-live="polite" data-testid="valor-reforco">
                  <span className="text-2xl font-medium text-muted-foreground">R$ </span>
                  <span className="font-heading text-5xl font-bold tracking-tight">{formatCentavos(reforco)}</span>
                </div>
                <div className="mt-6 grid w-full grid-cols-2 gap-3">
                  <Button type="button" variant="outline" className="h-14 text-lg" disabled={abrir.isPending} onClick={() => onOpenChange(false)}>
                    <X className="mr-2 h-5 w-5" /> Cancela
                  </Button>
                  <Button type="button" className="glow-success h-14 bg-success text-lg text-success-foreground hover:bg-success/90" disabled={abrir.isPending} onClick={() => void confirmar()}>
                    {abrir.isPending ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Check className="mr-2 h-5 w-5" />}
                    Confirma
                  </Button>
                </div>
              </div>
              <TecladoNumerico duploZero onTecla={digitar} onApagar={apagar} onLimpar={limpar} disabled={abrir.isPending} />
            </div>
          </div>
        ) : (
          <div className="p-10 text-center text-sm text-muted-foreground">
            {(dados.data && !dados.data.success && dados.data.erro) || "Não foi possível carregar os dados de abertura do caixa."}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function InfoItem({ icon: Icon, rotulo, valor }: { icon: typeof Monitor; rotulo: string; valor: string }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
        <Icon className="h-3 w-3" /> {rotulo}
      </div>
      <div className="text-sm font-semibold">{valor}</div>
    </div>
  );
}
