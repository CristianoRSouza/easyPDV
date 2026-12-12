"use client";

import { AlertTriangle, ClipboardList } from "lucide-react";
import type { ComandaPdv, ProdutoPdv } from "@easypdv/shared";
import { cn } from "@/shared/ui/cn";
import { GradeProdutos } from "@/modules/produtos/components/GradeProdutos";
import { CartaoComanda } from "@/modules/comandas/components/CartaoComanda";

interface PainelCatalogoProps {
  mostrarProdutos: boolean;
  mostrarComandas: boolean;
  produtos: ProdutoPdv[];
  carregandoProdutos: boolean;
  erroProdutos: string | null;
  onRecarregarProdutos: () => void;
  filtrando: boolean;
  onAdicionar: (p: ProdutoPdv) => void;
  comandas: ComandaPdv[];
  erroComandas: boolean;
  onComanda: (c: ComandaPdv) => void;
}

/** Grade de produtos + comandas (`Index.tsx:1066-1090`), sem os dados de exemplo do legado. */
export function PainelCatalogo(p: PainelCatalogoProps) {
  const ambos = p.mostrarProdutos && p.mostrarComandas;
  return (
    <div className="grid grid-cols-4 gap-4">
      {p.mostrarProdutos && (
        <div className={ambos ? "col-span-3" : "col-span-4"}>
          <GradeProdutos
            produtos={p.produtos}
            carregando={p.carregandoProdutos}
            erro={p.erroProdutos}
            onTentarNovamente={p.onRecarregarProdutos}
            onAdicionar={p.onAdicionar}
            colunas={ambos ? 3 : 4}
            filtrando={p.filtrando}
          />
        </div>
      )}
      {p.mostrarComandas && (
        <div className={ambos ? "col-span-1" : "col-span-4"}>
          {p.erroComandas ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-center text-sm" role="alert">
              <AlertTriangle className="h-5 w-5 text-destructive" /> Não foi possível carregar as comandas.
            </div>
          ) : p.comandas.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card/40 p-4 text-center text-sm text-muted-foreground">
              <ClipboardList className="h-5 w-5" /> Nenhuma comanda aberta.
            </div>
          ) : (
            <div className={cn("grid gap-3", ambos ? "grid-cols-1" : "grid-cols-2 md:grid-cols-4")}>
              {p.comandas.map((c) => (
                <CartaoComanda key={c.id} comanda={c} onClick={p.onComanda} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
