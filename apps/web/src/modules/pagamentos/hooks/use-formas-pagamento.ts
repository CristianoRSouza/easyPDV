"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { listarFormasPagamento, restaurarPreferenciasFormas, salvarPreferenciaForma } from "../api/pagamentos-api";
import type { FormaPagamento } from "../api/tipos";

export const FORMAS_PAGAMENTO_KEY = ["pagamentos", "formas"] as const;

/** `POST /formapagto/pdv`, cache de 5 min como no legado. */
export function useFormasPagamento() {
  return useQuery({ queryKey: FORMAS_PAGAMENTO_KEY, queryFn: listarFormasPagamento, staleTime: 5 * 60 * 1000, retry: 1 });
}

/**
 * Favoritar/esconder/restaurar (modo edição do painel). A fonte é só a API (`favorito`,
 * `escondido`, `ordem` do `/formapagto/pdv`): o legado mantinha uma cópia no localStorage.
 */
export function usePreferenciasFormas(formas: FormaPagamento[]) {
  const qc = useQueryClient();
  const recarregar = () => qc.invalidateQueries({ queryKey: FORMAS_PAGAMENTO_KEY });

  const salvar = useMutation({
    mutationFn: salvarPreferenciaForma,
    onSuccess: (r) => {
      if (r?.success) void recarregar();
      else toast.error(r?.msgerro || "Erro ao salvar preferência");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro ao salvar preferência"),
  });

  const restaurar = useMutation({
    mutationFn: restaurarPreferenciasFormas,
    onSuccess: (r) => {
      if (r?.success) {
        toast.success("Preferências restauradas com sucesso");
        void recarregar();
      } else toast.error(r?.msgerro || "Erro ao restaurar padrão");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro ao restaurar padrão"),
  });

  const alternarFavorito = (f: FormaPagamento) => {
    const favorito = f.favorito !== "S";
    const ordem = favorito ? formas.filter((x) => x.favorito === "S").length : 999;
    // Favorito e escondido são exclusivos (o contrato recusa os dois "S").
    salvar.mutate({ codigoFormaPagto: f.codigoFormaPagto, favorito: favorito ? "S" : "N", escondido: favorito ? "N" : f.escondido, ordem });
  };

  const alternarEscondido = (f: FormaPagamento) => {
    const escondido = f.escondido !== "S";
    salvar.mutate({ codigoFormaPagto: f.codigoFormaPagto, favorito: escondido ? "N" : f.favorito, escondido: escondido ? "S" : "N", ordem: f.ordem ?? 999 });
  };

  return { alternarFavorito, alternarEscondido, restaurarPadrao: () => restaurar.mutate(), salvando: salvar.isPending || restaurar.isPending };
}
