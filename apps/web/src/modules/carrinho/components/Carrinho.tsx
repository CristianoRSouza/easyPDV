"use client";

import { useEffect, useRef } from "react";
import { Percent, ShoppingCart } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { Separator } from "@/shared/ui/primitives/separator";
import { cn } from "@/shared/ui/cn";
import { formatReais } from "@/shared/format";
import { calcularTotaisExibidos, temItensAtivos, type EstadoCarrinho, type ItemCarrinho } from "../lib/carrinho";
import { LinhaItemCarrinho } from "./LinhaItemCarrinho";

interface CarrinhoProps {
  carrinho: EstadoCarrinho;
  ocupado: boolean;
  onAlterarQuantidade: (item: ItemCarrinho, quantidade: number) => void;
  onEstornar: (item: ItemCarrinho) => void;
  onAbrirDesconto: () => void;
  onFinalizar: () => void;
}

/**
 * Porta do `Cart.tsx`: itens (estornados riscados), totais do backend e os botões F7/F3.
 * Os atalhos ficam na tela de venda (`useAtalhosFrente`), para não disputar o F3 do checkout.
 */
export function Carrinho({ carrinho, ocupado, onAlterarQuantidade, onEstornar, onAbrirDesconto, onFinalizar }: CarrinhoProps) {
  const t = calcularTotaisExibidos(carrinho);
  const ativos = temItensAtivos(carrinho.itens);
  const lista = useRef<HTMLDivElement>(null);
  const qtdAnterior = useRef(carrinho.itens.length);

  // Item novo entra no topo: rola para ele (como o legado).
  useEffect(() => {
    if (carrinho.itens.length > qtdAnterior.current && lista.current) lista.current.scrollTop = 0;
    qtdAnterior.current = carrinho.itens.length;
  }, [carrinho.itens.length]);

  return (
    <section aria-label="Carrinho" className="flex h-full min-h-0 flex-col rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2 border-b border-border pb-3">
        <div className="rounded-lg bg-primary/15 p-2">
          <ShoppingCart className="h-5 w-5 text-primary" />
        </div>
        <h2 className="font-heading text-lg font-bold">Carrinho</h2>
        {t.qtdItens > 0 && (
          <>
            <span className="ml-auto rounded-full bg-primary/15 px-2.5 py-1 text-xs font-bold text-primary">
              {t.qtdItens} {t.qtdItens === 1 ? "item" : "itens"}
            </span>
            <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-bold">
              {t.qtdMercadorias.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} un
            </span>
          </>
        )}
      </div>

      <div ref={lista} className="mb-3 min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
        {carrinho.itens.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground">
            <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-muted/40">
              <ShoppingCart className="h-10 w-10 opacity-30" />
            </div>
            <p className="font-medium">Carrinho vazio</p>
            <p className="mt-1 text-sm">Adicione produtos para começar</p>
          </div>
        ) : (
          carrinho.itens.map((item) => (
            <LinhaItemCarrinho key={item.n_itemproduto} item={item} ocupado={ocupado} onAlterarQuantidade={onAlterarQuantidade} onEstornar={onEstornar} />
          ))
        )}
      </div>

      <Separator className="mb-3" />
      <div className="mb-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-medium text-muted-foreground">Subtotal</span>
          <span className="text-lg font-semibold" data-testid="subtotal">
            R$ {formatReais(t.subtotal)}
          </span>
        </div>
        {t.ajuste !== 0 && (
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">
              {t.ajuste < 0 ? "Desconto" : "Acréscimo"}
              {t.percentual}
            </span>
            <span className={cn("text-lg font-semibold", t.ajuste < 0 ? "text-destructive" : "text-success")} data-testid="ajuste">
              {t.ajuste < 0 ? "-" : "+"}R$ {formatReais(Math.abs(t.ajuste))}
            </span>
          </div>
        )}
        <div className="rounded-xl border-2 border-primary/40 bg-gradient-to-br from-primary/15 to-primary/5 p-4">
          <div className="flex items-center justify-between">
            <span className="font-heading text-lg font-bold uppercase tracking-wide">Total</span>
            <span className="font-heading text-3xl font-black text-primary" data-testid="total">
              R$ {formatReais(t.total)}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-2.5">
        <Button variant="outline" className="w-full" disabled={!ativos || ocupado} onClick={onAbrirDesconto}>
          <Percent className="h-4 w-4" />
          {t.ajuste !== 0 ? "Editar desconto/acréscimo" : "Desconto/acréscimo"}
          <kbd className="text-xs opacity-70">(F7)</kbd>
        </Button>
        <Button
          className="glow-success h-12 w-full bg-success text-base font-bold text-success-foreground hover:bg-success/90"
          disabled={!ativos}
          onClick={onFinalizar}
        >
          Finalizar venda
          <kbd className="rounded bg-success-foreground/20 px-1.5 font-mono text-[10px]">F3</kbd>
        </Button>
      </div>
    </section>
  );
}
