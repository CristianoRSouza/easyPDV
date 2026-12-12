"use client";

import { AlertTriangle, Package, PackageOpen, Plus, Scale } from "lucide-react";
import type { ProdutoPdv } from "@easypdv/shared";
import { Button } from "@/shared/ui/primitives/button";
import { Skeleton } from "@/shared/ui/primitives/skeleton";
import { cn } from "@/shared/ui/cn";
import { formatReais } from "@/shared/format";
import { fotoDoProduto } from "@/modules/venda/lib/mapeamentos";
import { vendidoAPeso } from "../lib/busca";

interface GradeProdutosProps {
  produtos: ProdutoPdv[];
  carregando: boolean;
  erro: string | null;
  onTentarNovamente: () => void;
  onAdicionar: (produto: ProdutoPdv) => void;
  colunas: 3 | 4;
  /** Há filtro digitado: o vazio diz "nenhum produto encontrado". */
  filtrando: boolean;
}

/**
 * Porta do `ProductGrid.tsx`. Sem os produtos de exemplo do legado: erro e lista vazia
 * aparecem como tais (telas.md §3.6).
 */
export function GradeProdutos({ produtos, carregando, erro, onTentarNovamente, onAdicionar, colunas, filtrando }: GradeProdutosProps) {
  const grade = colunas === 4 ? "grid-cols-2 md:grid-cols-4" : "grid-cols-2 md:grid-cols-3";
  if (carregando) {
    return (
      <div className={cn("grid gap-3", grade)} aria-label="Carregando produtos">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-48 rounded-xl" />
        ))}
      </div>
    );
  }
  if (erro) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-8 text-center" role="alert">
        <AlertTriangle className="h-8 w-8 text-destructive" />
        <p className="font-medium">Não foi possível carregar os produtos</p>
        <p className="text-sm text-muted-foreground">{erro}</p>
        <Button variant="outline" size="sm" onClick={onTentarNovamente}>
          Tentar novamente
        </Button>
      </div>
    );
  }
  if (produtos.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card/40 p-8 text-center text-muted-foreground">
        <PackageOpen className="h-8 w-8" />
        <p>{filtrando ? "Nenhum produto encontrado para a busca." : "Nenhum produto cadastrado para o PDV."}</p>
      </div>
    );
  }
  return (
    <div className={cn("grid gap-3", grade)}>
      {produtos.map((p) => {
        const foto = fotoDoProduto(p);
        return (
          <button
            key={p.codigoProduto}
            type="button"
            onClick={() => onAdicionar(p)}
            aria-label={`Adicionar ${p.descricao}`}
            className="group flex flex-col rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-primary/50 hover:bg-primary/5"
          >
            <div className="mb-2 flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-secondary">
              {foto ? (
                // eslint-disable-next-line @next/next/no-img-element -- foto em base64 ou URL de public vinda da API
                <img src={foto} alt="" className="h-full w-full object-cover" />
              ) : (
                <Package className="h-10 w-10 text-muted-foreground" />
              )}
            </div>
            <span className="text-xs text-muted-foreground">Cód: {p.codigoProduto}</span>
            <h3 className="line-clamp-2 text-sm font-semibold">{p.descricao}</h3>
            <div className="mt-auto flex items-center justify-between pt-1">
              <span className="font-bold text-primary">
                R$ {formatReais(p.precoVenda)}
                <span className="ml-1 text-xs font-normal text-muted-foreground">/{p.unidade}</span>
              </span>
              {vendidoAPeso(p.unidade) ? (
                <Scale className="h-4 w-4 text-muted-foreground" aria-label="Vendido a peso" />
              ) : (
                <Plus className="h-4 w-4 text-primary opacity-0 transition-opacity group-hover:opacity-100" />
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
