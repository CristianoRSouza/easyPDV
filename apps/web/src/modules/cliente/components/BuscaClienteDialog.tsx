"use client";

// CONTRATO DE INTEGRAÇÃO (docs/web-integracao.md) — dono: WEB-1.
// Porta do CustomerSearchDialog do legado: 8 filtros exclusivos, status de crédito,
// navegação por teclado (↑/↓/Enter).
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { Loader2, Search } from "lucide-react";
import type { ClienteConsulta } from "@easypdv/shared";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";
import { Input } from "@/shared/ui/primitives/input";
import { ApiError } from "@/shared/http/api-error";
import { consultarClientes } from "../api/cliente-api";
import { FILTROS_CLIENTE, clienteSelecionado, corpoConsulta, filtroPreenchido, valorDoFiltro, type FiltroCliente } from "../lib/cliente";
import { CartaoCliente } from "./CartaoCliente";

export interface ClienteSelecionado {
  codigo: string;
  nome: string;
  documento: string;
  telefone: string;
  status_credito?: string;
  obs?: string;
}

export interface BuscaClienteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelecionar: (c: ClienteSelecionado) => void;
}

export function BuscaClienteDialog({ open, onOpenChange, onSelecionar }: BuscaClienteDialogProps) {
  const [filtro, setFiltro] = useState<FiltroCliente>(null);
  const [clientes, setClientes] = useState<ClienteConsulta[] | null>(null);
  const [indice, setIndice] = useState(0);
  const [buscando, setBuscando] = useState(false);
  /** Filtro da última busca: Enter no mesmo filtro escolhe o destacado em vez de buscar de novo. */
  const [buscado, setBuscado] = useState<FiltroCliente>(null);
  const primeiroCampo = useRef<HTMLInputElement>(null);
  const cartoes = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    setFiltro(null);
    setClientes(null);
    setBuscado(null);
    setIndice(0);
    const t = setTimeout(() => primeiroCampo.current?.focus(), 50);
    return () => clearTimeout(t);
  }, [open]);

  const buscar = async () => {
    if (buscando) return;
    if (!filtroPreenchido(filtro)) {
      toast.error("Preencha pelo menos um campo de busca.");
      return;
    }
    setBuscando(true);
    setBuscado(filtro);
    try {
      const r = await consultarClientes(corpoConsulta(filtro));
      if (r?.success) {
        setClientes(r.data.clientes);
        setIndice(0);
        if (r.data.clientes.length === 0) toast.info("Nenhum cliente encontrado.");
      } else {
        setClientes([]);
        toast.error(r?.error || r?.msgErro || "Nenhum cliente encontrado.");
      }
    } catch (e) {
      setClientes([]);
      toast.error(e instanceof ApiError ? e.message : "Erro ao buscar clientes.");
    } finally {
      setBuscando(false);
    }
  };

  const escolher = (c: ClienteConsulta | undefined) => {
    if (!c) return;
    onSelecionar(clienteSelecionado(c));
    onOpenChange(false);
  };

  const mover = (delta: number) => {
    if (!clientes?.length) return;
    const novo = Math.max(0, Math.min(clientes.length - 1, indice + delta));
    setIndice(novo);
    cartoes.current[novo]?.scrollIntoView({ block: "nearest" });
  };

  // Enter num filtro busca; com resultados, ↑/↓ navegam e Enter (fora de um filtro) escolhe.
  const onKeyDown = (e: KeyboardEvent) => {
    const noFiltro = (e.target as HTMLElement).dataset.filtro === "1";
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!clientes?.length) return;
      e.preventDefault();
      mover(e.key === "ArrowDown" ? 1 : -1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const jaBuscado = !!clientes?.length && buscado?.campo === filtro?.campo && buscado?.valor === filtro?.valor;
      if (noFiltro && !jaBuscado) void buscar();
      else escolher(clientes?.[indice]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-6xl flex-col gap-0 overflow-hidden border-border bg-card p-0" onKeyDown={onKeyDown}>
        <div className="flex items-center gap-3 border-b border-border bg-gradient-to-r from-primary/10 to-transparent px-6 pb-4 pt-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/15">
            <Search className="h-6 w-6 text-primary" />
          </div>
          <div>
            <DialogTitle className="font-heading text-xl">Buscar cliente</DialogTitle>
            <DialogDescription>Preencha um filtro e tecle Enter. ↑/↓ escolhem; Enter confirma.</DialogDescription>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 gap-4 p-4">
          <div className="flex w-72 shrink-0 flex-col gap-2 overflow-y-auto rounded-xl border border-border bg-background/40 p-3">
            {FILTROS_CLIENTE.map((f, i) => (
              <label key={f.campo} className="space-y-0.5">
                <span className="text-[11px] font-semibold text-muted-foreground">{f.rotulo}</span>
                <Input
                  ref={i === 0 ? primeiroCampo : undefined}
                  data-filtro="1"
                  value={filtro?.campo === f.campo ? filtro.valor : ""}
                  placeholder={f.placeholder}
                  onChange={(e) => setFiltro({ campo: f.campo, valor: valorDoFiltro(f.campo, e.target.value) })}
                  className="h-9"
                />
              </label>
            ))}
            <Button className="mt-2" disabled={buscando || !filtroPreenchido(filtro)} onClick={() => void buscar()}>
              {buscando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Buscar
            </Button>
          </div>

          <div className="flex min-h-[420px] min-w-0 flex-1 flex-col">
            <div className="mb-2 text-xs text-muted-foreground">
              {clientes ? `${clientes.length} cliente(s) encontrado(s)` : "Os resultados aparecem aqui."}
            </div>
            <div role="listbox" aria-label="Clientes encontrados" className="flex-1 space-y-2 overflow-y-auto pr-1">
              {buscando && (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              )}
              {!buscando &&
                clientes?.map((c, i) => (
                  <CartaoCliente
                    key={`${c.codigo_cliente}-${i}`}
                    ref={(el) => {
                      cartoes.current[i] = el;
                    }}
                    cliente={c}
                    selecionado={i === indice}
                    onEscolher={() => escolher(c)}
                    onFoco={() => setIndice(i)}
                  />
                ))}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
