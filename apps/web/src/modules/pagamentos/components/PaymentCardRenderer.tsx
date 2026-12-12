"use client";

import { useState } from "react";
import { ChevronDown, Trash2 } from "lucide-react";
import { formatCentavos } from "@/shared/format";
import { Button } from "@/shared/ui/primitives/button";
import { cn } from "@/shared/ui/cn";
import { formatarDataBR } from "../lib/datas";
import { agruparPagamentos, podeEditar, tituloGrupo, type GrupoPagamentos, type Pagamento } from "../lib/mapear-pagamento";
import { CartaoPagamento } from "./CartaoPagamento";

export interface PaymentCardRendererProps {
  pagamentos: Pagamento[];
  onEditar: (p: Pagamento) => void;
  /** Recebe a primeira parcela do lançamento (a exclusão apaga o lançamento inteiro). */
  onExcluir: (p: Pagamento) => void;
}

/** Pagamentos lançados, agrupados por `ItemParcela`: 1 parcela = cartão; várias = grupo recolhível. */
export function PaymentCardRenderer({ pagamentos, onEditar, onExcluir }: PaymentCardRendererProps) {
  const grupos = agruparPagamentos(pagamentos);
  return (
    <div className="space-y-2.5">
      {grupos.map((g) => {
        const unico = g.pagamentos.length === 1 ? g.pagamentos[0] : undefined;
        return unico ? (
          <CartaoPagamento key={g.chave} pagamento={unico} onEditar={podeEditar(unico) ? onEditar : undefined} onExcluir={onExcluir} />
        ) : (
          <GrupoParcelas key={g.chave} grupo={g} onEditar={onEditar} onExcluir={onExcluir} />
        );
      })}
    </div>
  );
}

function GrupoParcelas({ grupo, onEditar, onExcluir }: { grupo: GrupoPagamentos; onEditar: (p: Pagamento) => void; onExcluir: (p: Pagamento) => void }) {
  const [aberto, setAberto] = useState(false);
  const primeiro = grupo.pagamentos[0];
  if (!primeiro) return null;
  const qtde = grupo.pagamentos.length;
  const titulo = tituloGrupo(grupo, (c) => `R$ ${formatCentavos(c)}`);

  return (
    <div className="overflow-hidden rounded-xl border-2 border-primary/30 bg-primary/5 p-4" data-testid="grupo-parcelas">
      <div className="flex items-start justify-between gap-4">
        <button type="button" className="min-w-0 flex-1 space-y-1 text-left" aria-expanded={aberto} onClick={() => setAberto((v) => !v)}>
          <h4 className="break-words font-heading text-base font-bold text-primary">{titulo}</h4>
          {primeiro.tipo !== "dinheiro" && (
            <p className="flex flex-wrap gap-2 text-sm text-muted-foreground">
              <span className="font-bold text-foreground">Total: R$ {formatCentavos(grupo.totalCentavos)}</span>
              {primeiro.dataVencimento && (
                <span>
                  · {qtde > 1 ? "Primeiro vencimento" : "Vencimento"}: {formatarDataBR(primeiro.dataVencimento)}
                </span>
              )}
            </p>
          )}
        </button>
        <div className="flex flex-shrink-0 items-center gap-2">
          <Button variant="ghost" size="icon" className="h-9 w-9 text-muted-foreground hover:bg-destructive/15 hover:text-destructive" aria-label={`Excluir ${primeiro.descricao}`} onClick={() => onExcluir(primeiro)}>
            <Trash2 className="h-5 w-5" />
          </Button>
          <button type="button" aria-label={aberto ? "Recolher parcelas" : "Ver parcelas"} onClick={() => setAberto((v) => !v)}>
            <ChevronDown className={cn("h-6 w-6 text-primary transition-transform", aberto && "rotate-180")} />
          </button>
        </div>
      </div>
      {aberto && (
        <div className="space-y-2.5 pt-3">
          {grupo.pagamentos.map((p) => (
            <CartaoPagamento key={p.id} pagamento={p} mostrarExcluir={false} onEditar={podeEditar(p) ? onEditar : undefined} />
          ))}
        </div>
      )}
    </div>
  );
}
