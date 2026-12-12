"use client";

// CONTRATO DE INTEGRAÇÃO (docs/web-integracao.md) — dono: WEB-3.
import { useCallback, type KeyboardEvent, type ReactNode } from "react";
import { BadgeCheck, Building2, Calendar, CreditCard, FileText, Hash, Loader2, RotateCcw, Wallet, X, XOctagon } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent } from "@/shared/ui/primitives/dialog";
import { formatReais } from "@/shared/format";
import { useCancelamentoTEF } from "../hooks/use-cancelamento-tef";
import { TEFDialogHeader } from "./TEFDialogHeader";
import { TEFStatusPanel } from "./TEFStatusPanel";

export interface TransacaoTEFCancelamento {
  valor: number;
  valorTotal?: number;
  nsu: string;
  tef_vinculado: string;
  autorizacao?: string;
  bandeira?: string;
  adquirente?: string;
  tipoPagamento?: string;
  dataVencimento?: string;
  parcelas?: number;
  descricaoDCP?: string;
}

export interface CancelarTEFDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transacao: TransacaoTEFCancelamento | null;
  n_controlecaixa: number;
  n_codigocupom: number;
  /** Cancelamento aprovado no pinpad e gravado (POST /venda/tef/cancelar-transacao). */
  onCancelado: () => void;
}

/**
 * Porta do `CancelarTEFDialog.tsx` legado: cancela no pinpad e grava no backend. Quem chama
 * exclui o pagamento (`/venda/formapagto/delete`) em `onCancelado`.
 * Enter confirma; Esc fecha (só quando nada está em andamento).
 */
export function CancelarTEFDialog({ open, onOpenChange, transacao, n_controlecaixa, n_codigocupom, onCancelado }: CancelarTEFDialogProps) {
  const fechar = useCallback(() => onOpenChange(false), [onOpenChange]);
  const c = useCancelamentoTEF({ open, transacao, n_controlecaixa, n_codigocupom, onCancelado });
  const { pinpad, fase } = c;

  const aoMudarAbertura = (aberto: boolean) => {
    if (!aberto && !c.podeFechar) return;
    onOpenChange(aberto);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && !c.podeFechar) {
      e.preventDefault();
      e.stopPropagation();
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (fase === "pronto" && pinpad.conectado) void c.cancelar();
    }
  };

  if (!transacao) return null;

  const total = transacao.valorTotal ?? transacao.valor;
  return (
    <Dialog open={open} onOpenChange={aoMudarAbertura}>
      <DialogContent
        hideClose={!c.podeFechar}
        className="max-w-2xl gap-0 overflow-hidden border-border bg-card p-0"
        onKeyDown={onKeyDown}
        onInteractOutside={(e) => !c.podeFechar && e.preventDefault()}
      >
        <TEFDialogHeader icone={XOctagon} titulo={pinpad.titulo} subtitulo="Cancelamento de pagamento TEF">
          <div className="pr-6 text-right">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Valor a cancelar</div>
            <div className="font-heading text-4xl font-bold text-destructive">R$ {formatReais(total)}</div>
          </div>
        </TEFDialogHeader>

        <div className="space-y-4 p-6">
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-background/40 p-4 md:grid-cols-3" data-testid="dados-transacao">
            <Info icone={Hash} rotulo="NSU" valor={<span className="font-mono">{transacao.nsu}</span>} />
            <Info icone={BadgeCheck} rotulo="Autorização" valor={transacao.autorizacao || "—"} />
            <Info icone={CreditCard} rotulo="Bandeira" valor={transacao.bandeira || "—"} />
            <Info icone={Building2} rotulo="Adquirente" valor={transacao.adquirente || "—"} />
            <Info icone={Wallet} rotulo="Tipo" valor={transacao.descricaoDCP || transacao.tipoPagamento || "—"} />
            <Info icone={Calendar} rotulo="Parcelas" valor={transacao.parcelas ? `${transacao.parcelas}x` : "—"} />
          </div>

          <TEFStatusPanel painel={pinpad.painel} onReconectar={fase === "pronto" && !c.ocupado ? () => void pinpad.conectar() : undefined} reconectando={pinpad.conectando} />

          {fase === "sem-registro" ? (
            <div className="space-y-3 rounded-xl border border-warning/40 bg-warning/10 p-4" role="alert" data-testid="cancelado-sem-registro">
              <p className="text-sm">
                <strong className="text-warning">A transação foi cancelada no cartão</strong>, mas o servidor não gravou o cancelamento
                {c.erroRegistro ? ` (${c.erroRegistro})` : ""}. Tente gravar de novo; se o servidor continuar fora, prossiga — o cancelamento fica registrado para auditoria.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Button type="button" className="h-12 bg-success text-success-foreground hover:bg-success/90" disabled={c.ocupado} onClick={() => void c.tentarGravarDeNovo()}>
                  {c.ocupado ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-2 h-4 w-4" />}
                  Tentar gravar de novo
                </Button>
                <Button type="button" variant="outline" className="h-12" disabled={c.ocupado} onClick={() => void c.prosseguirSemRegistro()}>
                  <FileText className="mr-2 h-4 w-4" /> Prosseguir
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Button type="button" variant="outline" className="h-14 text-lg" disabled={!c.podeFechar} onClick={fechar}>
                <X className="mr-2 h-5 w-5" /> Voltar
              </Button>
              <Button
                type="button"
                className="h-14 bg-destructive text-lg text-destructive-foreground hover:bg-destructive/90"
                disabled={c.ocupado || fase !== "pronto" || !pinpad.conectado}
                onClick={() => void c.cancelar()}
              >
                {c.ocupado ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <XOctagon className="mr-2 h-5 w-5" />}
                Confirmar cancelamento
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Info({ icone: Icone, rotulo, valor }: { icone: typeof Hash; rotulo: string; valor: ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
        <Icone className="h-3 w-3" /> {rotulo}
      </div>
      <div className="text-sm font-semibold">{valor}</div>
    </div>
  );
}
