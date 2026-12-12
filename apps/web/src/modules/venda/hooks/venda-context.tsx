"use client";

// CONTRATO DE INTEGRAÇÃO (docs/web-integracao.md) — dono: WEB-1 (frente de caixa).
// API pública fixa: VendaProvider, useVenda() → { vendaAberta, definirVenda, recarregar }.
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { buscarVendaAberta } from "../api/venda-api";
import { vendaDaResposta } from "../lib/mapeamentos";

export interface VendaAberta {
  n_controlecaixa: number;
  n_codigocupom: number;
  d_data?: string;
  cliente?: { codigo: string; nome: string; documento?: string; preferencia?: string } | null;
}

interface VendaContexto {
  vendaAberta: VendaAberta | null;
  definirVenda: (v: VendaAberta | null) => void;
  /** Rebusca a venda aberta na API (POST /venda/aberta) e atualiza o contexto. */
  recarregar: () => Promise<void>;
}

const Ctx = createContext<VendaContexto | null>(null);

/**
 * Venda em andamento do terminal. Diferente do legado, não fica no localStorage: a fonte é
 * a API (`/venda/aberta`), que a frente de caixa consulta ao abrir (decisoes.md item 3).
 *
 * `recarregar` padrão: relê `/venda/aberta` do caixa da venda atual (sem venda, não há o que
 * reler). A prop `recarregar` substitui esse comportamento (testes, telas isoladas).
 */
export function VendaProvider({ children, recarregar }: { children: ReactNode; recarregar?: () => Promise<VendaAberta | null> }) {
  const [vendaAberta, setVenda] = useState<VendaAberta | null>(null);
  const vendaRef = useRef<VendaAberta | null>(null);
  const definirVenda = useCallback((v: VendaAberta | null) => {
    vendaRef.current = v;
    setVenda(v);
  }, []);

  const recarregarVenda = useCallback(async () => {
    if (recarregar) {
      definirVenda(await recarregar());
      return;
    }
    const atual = vendaRef.current;
    if (!atual) return;
    const resposta = await buscarVendaAberta(atual.n_controlecaixa);
    // Erro de negócio (success:false) não derruba a venda conhecida.
    if (resposta?.success) definirVenda(vendaDaResposta(resposta));
  }, [recarregar, definirVenda]);

  const valor = useMemo(() => ({ vendaAberta, definirVenda, recarregar: recarregarVenda }), [vendaAberta, definirVenda, recarregarVenda]);
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useVenda(): VendaContexto {
  const c = useContext(Ctx);
  if (!c) throw new Error("useVenda fora do VendaProvider");
  return c;
}
