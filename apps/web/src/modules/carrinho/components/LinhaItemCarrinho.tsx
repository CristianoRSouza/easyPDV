"use client";

import { forwardRef } from "react";
import { Minus, Package, Plus, Trash2 } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { cn } from "@/shared/ui/cn";
import { formatReais } from "@/shared/format";
import type { ItemCarrinho } from "../lib/carrinho";

interface LinhaItemCarrinhoProps {
  item: ItemCarrinho;
  ocupado: boolean;
  onAlterarQuantidade: (item: ItemCarrinho, quantidade: number) => void;
  onEstornar: (item: ItemCarrinho) => void;
}

const fmtQtd = (q: number) => (Number.isInteger(q) ? String(q) : q.toLocaleString("pt-BR", { maximumFractionDigits: 3 }));

/** Um item do carrinho (estornado fica riscado, como no legado). */
export const LinhaItemCarrinho = forwardRef<HTMLDivElement, LinhaItemCarrinhoProps>(function LinhaItemCarrinho(
  { item, ocupado, onAlterarQuantidade, onEstornar },
  ref,
) {
  const riscado = item.estornado && "line-through text-muted-foreground";
  const temAjuste = item.desconto > 0 || item.acrescimo > 0;
  return (
    <div
      ref={ref}
      data-testid={`item-${item.n_itemproduto}`}
      className={cn(
        "flex gap-3 rounded-xl border p-3 transition-colors",
        item.estornado ? "border-destructive/30 bg-destructive/5 opacity-60" : "border-border bg-secondary/40 hover:border-primary/30",
      )}
    >
      <div className="flex shrink-0 flex-col items-center gap-1">
        <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-lg bg-background">
          {item.foto ? (
            // eslint-disable-next-line @next/next/no-img-element -- foto em base64 ou URL de public vinda da API
            <img src={item.foto} alt={item.descricao} className={cn("h-full w-full object-cover", item.estornado && "grayscale")} />
          ) : (
            <Package className="h-6 w-6 text-muted-foreground" />
          )}
        </div>
        <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-bold text-muted-foreground">#{item.n_itemproduto}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-0.5 flex items-center gap-2">
          <h3 className={cn("truncate text-sm font-semibold", riscado)}>{item.descricao}</h3>
          {item.estornado && (
            <span className="rounded-full bg-destructive px-2 py-0.5 text-[10px] font-semibold text-destructive-foreground">ESTORNADO</span>
          )}
        </div>
        <p className="mb-1 text-xs text-muted-foreground">
          Cód: {item.n_codigoproduto}
          {item.codigo && item.codigo !== String(item.n_codigoproduto) ? ` · ${item.codigo}` : ""}
        </p>
        {temAjuste && (
          <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Unit: R$ {formatReais(item.preco_unitario_bruto)} · Total: R$ {formatReais(item.total_item_bruto)}
            </span>
            {item.desconto > 0 && <span className="font-medium text-destructive">Desc: R$ {formatReais(item.desconto)}</span>}
            {item.acrescimo > 0 && <span className="font-medium text-success">Acrés: +R$ {formatReais(item.acrescimo)}</span>}
          </div>
        )}
        <div className="mb-2 flex items-center justify-between">
          <span className={cn("font-bold text-primary", riscado)}>R$ {formatReais(item.preco_unitario_liquido)}</span>
          <span className={cn("font-heading text-lg font-bold text-primary", riscado)}>R$ {formatReais(item.total_item_liquido)}</span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="icon"
            variant="outline"
            className="h-8 w-8"
            aria-label={`Diminuir ${item.descricao}`}
            disabled={ocupado || item.estornado || item.quantidade <= 1}
            onClick={() => onAlterarQuantidade(item, item.quantidade - 1)}
          >
            <Minus className="h-3 w-3" />
          </Button>
          <span className={cn("min-w-[72px] text-center text-lg font-bold", riscado)}>
            {fmtQtd(item.quantidade)} {item.unidade}
          </span>
          <Button
            size="icon"
            variant="outline"
            className="h-8 w-8"
            aria-label={`Aumentar ${item.descricao}`}
            disabled={ocupado || item.estornado}
            onClick={() => onAlterarQuantidade(item, item.quantidade + 1)}
          >
            <Plus className="h-3 w-3" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="ml-auto h-8 w-8 text-destructive hover:bg-destructive/15 hover:text-destructive"
            aria-label={`Estornar ${item.descricao}`}
            disabled={ocupado || item.estornado}
            onClick={() => onEstornar(item)}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
});
