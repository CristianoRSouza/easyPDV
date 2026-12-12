"use client";

import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Check, CheckCircle2, Loader2, XCircle } from "lucide-react";
import { formatReais } from "@/shared/format";
import { Alert, AlertDescription } from "@/shared/ui/primitives/alert";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";
import { Input } from "@/shared/ui/primitives/input";
import { cn } from "@/shared/ui/cn";
import type { PendenciasNcm } from "../api/nfce-api";
import { useValidacaoNcm } from "../hooks/use-validacao-ncm";
import { montarItensCorrecao } from "../lib/ncm";

// CONTRATO INTERNO DO WEB-2. Autocontido: valida cada NCM digitado e corrige no cadastro.
export interface ValidarNCMDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pendencias: PendenciasNcm | null;
  /** NCMs corrigidos (`/nfce/corrigir-ncm` ok): segue para a emissão. */
  onCorrigido: () => void;
  /** "Prosseguir sem corrigir". */
  onProsseguir: () => void;
}

/** Itens da venda com NCM pendente: digita o NCM novo (validado no cadastro) e corrige todos de uma vez. */
export function ValidarNCMDialog({ open, onOpenChange, pendencias, onCorrigido, onProsseguir }: ValidarNCMDialogProps) {
  const { editados, status, alterar, salvar } = useValidacaoNcm(open);
  const [salvando, setSalvando] = useState(false);
  const itens = pendencias?.itens ?? [];

  const corrigirTodos = async () => {
    const montagem = montarItensCorrecao(itens, editados, status);
    if (!montagem.ok) {
      toast.error("NCM inválido", { description: montagem.erro });
      return;
    }
    setSalvando(true);
    try {
      const r = await salvar(montagem.itens);
      if (!r?.success) {
        toast.error("Erro ao salvar NCMs", { description: r?.erro || r?.msgErro || "Não foi possível atualizar os NCMs." });
        return;
      }
      if (r.data.itens_com_erro > 0) {
        const detalhes = (r.data.erros ?? []).map((e) => `Produto ${e.n_codigoproduto}: ${e.erro}`).join("\n");
        toast.warning("NCMs parcialmente atualizados", {
          description: `${r.data.itens_atualizados} de ${r.data.itens_recebidos} NCM(s) salvos. ${detalhes}${r.msgErro ? `
${r.msgErro}` : ""}`,
        });
      } else {
        // Desde que o cadastro vem de public (ERP), a correção vale só para esta venda: a API avisa em msgErro.
        toast.success("NCMs atualizados", { description: r.msgErro || `${r.data.itens_atualizados} NCM(s) salvos com sucesso` });
      }
      // Quem fecha é o Checkout (segue para a emissão); onOpenChange(false) aqui seria "cancelar".
      onCorrigido();
    } catch {
      toast.error("Erro ao salvar NCMs", { description: "Não foi possível atualizar os NCMs. Tente novamente." });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !salvando && onOpenChange(v)}>
      <DialogContent className="max-h-[85vh] max-w-2xl gap-4 overflow-y-auto border-border bg-card">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-warning/30 bg-warning/15">
            <AlertTriangle className="h-6 w-6 text-warning" />
          </div>
          <div>
            <DialogTitle className="font-heading text-xl">NCM pendente</DialogTitle>
            <DialogDescription>{pendencias?.total_itens_pendentes ?? itens.length} item(ns) com NCM inválido ou ausente</DialogDescription>
          </div>
        </div>

        <Alert className="border-warning/40 bg-warning/10">
          <AlertDescription className="text-sm">
            Informe o NCM correto de cada item (8 dígitos). Ele será validado no cadastro e gravado no produto.
          </AlertDescription>
        </Alert>

        <ul className="space-y-3">
          {itens.map((item) => {
            const st = status[item.n_itemproduto];
            const id = `ncm-${item.n_itemproduto}`;
            return (
              <li key={item.n_itemproduto} className="space-y-2 rounded-xl border border-border bg-background/40 p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{item.str_descricao}</p>
                    <p className="text-xs text-muted-foreground">
                      Código {item.str_codigoproduto} · NCM atual: {item.str_ncm || "—"}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold">R$ {formatReais(item.n_totalitem)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor={id} className="sr-only">
                    Novo NCM de {item.str_descricao}
                  </label>
                  <Input
                    id={id}
                    inputMode="numeric"
                    placeholder="0000.00.00"
                    value={editados[item.n_itemproduto] ?? ""}
                    onChange={(e) => alterar(item.n_itemproduto, e.target.value)}
                    disabled={salvando}
                    className={cn("max-w-48 font-mono", st?.valido === true && "border-success", st?.valido === false && "border-destructive")}
                  />
                  {st?.validando && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
                  {st?.valido === true && <CheckCircle2 className="h-4 w-4 text-success" />}
                  {st?.valido === false && <XCircle className="h-4 w-4 text-destructive" />}
                  {st?.mensagem && (
                    <span className={cn("text-xs", st.valido === false ? "text-destructive" : "text-muted-foreground")}>{st.mensagem}</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="outline" disabled={salvando} onClick={onProsseguir}>
            Prosseguir sem corrigir
          </Button>
          <Button type="button" disabled={salvando} onClick={() => void corrigirTodos()}>
            {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            Corrigir todos
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

