"use client";

import { ChevronDown, ChevronUp, Loader2, Package, Receipt, Scale, Search } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";

interface BarraAcoesPdvProps {
  mostrarProdutos: boolean;
  mostrarComandas: boolean;
  onAlternarProdutos: () => void;
  onAlternarComandas: () => void;
  onBuscarCliente: () => void;
  onCapturarPeso: () => void;
  pesando: boolean;
}

/** Botões Produtos / Comandas / Buscar cliente / Capturar peso (`Index.tsx:1012-1064`). */
export function BarraAcoesPdv(p: BarraAcoesPdvProps) {
  const Seta = ({ aberto }: { aberto: boolean }) => (aberto ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />);
  return (
    <div className="flex flex-wrap gap-2 rounded-xl border border-border bg-card/60 p-3">
      <Button size="sm" variant={p.mostrarProdutos ? "default" : "outline"} aria-pressed={p.mostrarProdutos} onClick={p.onAlternarProdutos}>
        <Package className="h-4 w-4" /> <Seta aberto={p.mostrarProdutos} /> Produtos
      </Button>
      <Button size="sm" variant={p.mostrarComandas ? "default" : "outline"} aria-pressed={p.mostrarComandas} onClick={p.onAlternarComandas}>
        <Receipt className="h-4 w-4" /> <Seta aberto={p.mostrarComandas} /> Comandas
      </Button>
      <Button size="sm" variant="outline" onClick={p.onBuscarCliente}>
        <Search className="h-4 w-4" /> Buscar cliente
      </Button>
      <Button size="sm" variant="outline" disabled={p.pesando} onClick={p.onCapturarPeso}>
        {p.pesando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Scale className="h-4 w-4" />} Capturar peso
      </Button>
    </div>
  );
}
