"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, Loader2, X, XCircle } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";
import { Textarea } from "@/shared/ui/primitives/textarea";
import { cn } from "@/shared/ui/cn";
import { formatReais, pad6 } from "@/shared/format";
import { useSessao } from "@/modules/sessao/hooks/use-sessao";
import { SenhaLiberacaoDialog } from "@/modules/liberacao/components/SenhaLiberacaoDialog";
import { OPERACAO } from "@/modules/liberacao/lib/liberacao";
import { buscarVendaAberta, estornarVenda, mensagemErro } from "../api/venda-api";
import { mensagemDeFalha } from "../hooks/use-venda-atual";
import { useVenda } from "../hooks/venda-context";

export const MOTIVO_MIN = 15;
export const MOTIVO_MAX = 300;

/** Mesma regra do `motivoSchema` legado (e do contrato `vendaEstornarRequisicao`). */
export function erroMotivo(motivo: string): string | null {
  const t = motivo.trim();
  if (t.length === 0) return null;
  if (t.length < MOTIVO_MIN) return `O motivo deve ter no mínimo ${MOTIVO_MIN} caracteres`;
  if (t.length > MOTIVO_MAX) return `O motivo deve ter no máximo ${MOTIVO_MAX} caracteres`;
  return null;
}

interface CancelarVendaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onVendaCancelada: () => void;
}

/**
 * Porta do `CancelarVendaModal.tsx`: mostra o total (`/venda/aberta`), pede o motivo e cancela
 * (`/venda/estornar`). Diferente do legado, exige a senha de liberação (operação 30, com dupla
 * liberação se configurada) e manda quem liberou — o legado mandava o próprio operador.
 */
export function CancelarVendaDialog({ open, onOpenChange, onVendaCancelada }: CancelarVendaDialogProps) {
  const { vendaAberta: venda } = useVenda();
  const { data: operador } = useSessao();
  const [motivo, setMotivo] = useState("");
  const [total, setTotal] = useState<number | null>(null);
  const [pedindoSenha, setPedindoSenha] = useState(false);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!open || !venda) return;
    setMotivo("");
    setTotal(null);
    let vivo = true;
    buscarVendaAberta(venda.n_controlecaixa)
      .then((r) => vivo && setTotal(r?.success ? (r.totais?.totais.total_liquido ?? 0) : 0))
      .catch(() => vivo && setTotal(0));
    return () => {
      vivo = false;
    };
  }, [open, venda]);

  if (!venda) return null;
  const erro = erroMotivo(motivo);
  const valido = !erro && motivo.trim().length >= MOTIVO_MIN;

  const cancelar = async (lib: { idLiberacao: number | null; codigoOperadorLiberou: number }) => {
    if (!operador) return void toast.error("Sessão expirada. Entre novamente.");
    setEnviando(true);
    try {
      const r = await estornarVenda({
        n_controlecaixa: venda.n_controlecaixa,
        n_codigocupom: venda.n_codigocupom,
        n_codigooperador: operador.codigoOperador,
        n_codigooperador_liberacao: lib.codigoOperadorLiberou,
        motivo_cancelamento: motivo.trim(),
        ...(lib.idLiberacao ? { id_liberacao: lib.idLiberacao } : {}),
      });
      if (!r?.success) return void toast.error(mensagemErro(r, "Erro ao cancelar a venda."));
      toast.success("Venda cancelada com sucesso!");
      onOpenChange(false);
      onVendaCancelada();
    } catch (e) {
      toast.error(mensagemDeFalha(e, "Erro ao cancelar a venda."));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(v) => !enviando && onOpenChange(v)}>
        <DialogContent className="max-w-2xl gap-0 overflow-hidden border-border bg-card p-0">
          <div className="flex items-start justify-between border-b border-border bg-gradient-to-r from-destructive/10 to-transparent px-6 pb-4 pt-6">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-destructive/30 bg-destructive/15">
                <XCircle className="h-6 w-6 text-destructive" />
              </div>
              <div>
                <DialogTitle className="font-heading text-xl">Cancelar venda</DialogTitle>
                <DialogDescription>Cancelamento da venda #{pad6(venda.n_codigocupom)}</DialogDescription>
              </div>
            </div>
            <div className="pr-6 text-right">
              <div className="text-xs uppercase tracking-wider text-muted-foreground">Valor da venda</div>
              <div className="font-heading text-3xl font-bold text-destructive" data-testid="total-cancelar">
                {total === null ? "…" : `R$ ${formatReais(total)}`}
              </div>
            </div>
          </div>

          <div className="space-y-4 p-6">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-background/40 p-3 text-center md:grid-cols-4">
              <Info rotulo="Venda" valor={`#${pad6(venda.n_codigocupom)}`} />
              <Info rotulo="Caixa" valor={`#${pad6(venda.n_controlecaixa)}`} />
              <Info rotulo="Operador" valor={operador ? `${operador.codigoOperador} - ${operador.nomeOperador}` : "—"} />
              <Info rotulo="Cliente" valor={venda.cliente ? `${venda.cliente.codigo} - ${venda.cliente.nome}` : "—"} />
            </div>

            <label className="block space-y-2">
              <span className="font-medium">Motivo do cancelamento *</span>
              <Textarea
                autoFocus
                rows={4}
                maxLength={MOTIVO_MAX}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder={`Informe o motivo do cancelamento (mínimo ${MOTIVO_MIN} caracteres)…`}
                className={cn("resize-none", erro && "border-destructive ring-2 ring-destructive/40")}
              />
              <span className="flex justify-between text-xs text-muted-foreground">
                <span className={cn(erro && "text-destructive")}>{erro ?? `Mínimo ${MOTIVO_MIN}, máximo ${MOTIVO_MAX} caracteres.`}</span>
                <span>
                  {motivo.length}/{MOTIVO_MAX}
                </span>
              </span>
            </label>

            <p className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              Esta ação não pode ser desfeita. Todos os itens da venda serão estornados. Exige senha de liberação.
            </p>

            <div className="flex justify-center gap-3 pt-1">
              <Button variant="outline" className="h-12 min-w-32" disabled={enviando} onClick={() => onOpenChange(false)}>
                <X className="h-4 w-4" /> Voltar
              </Button>
              <Button variant="destructive" className="h-12 min-w-32" disabled={!valido || enviando} onClick={() => setPedindoSenha(true)}>
                {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />} Confirmar cancelamento
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <SenhaLiberacaoDialog
        open={pedindoSenha}
        onOpenChange={setPedindoSenha}
        codigoOperacao={OPERACAO.CANCELAR_VENDA}
        mensagem={`Cancelamento da venda #${pad6(venda.n_codigocupom)}`}
        observacao={motivo.trim()}
        n_controlecaixa={venda.n_controlecaixa}
        n_codigocupom={venda.n_codigocupom}
        onLiberado={(lib) => void cancelar(lib)}
      />
    </>
  );
}

function Info({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{rotulo}</p>
      <p className="truncate text-sm font-semibold">{valor}</p>
    </div>
  );
}
