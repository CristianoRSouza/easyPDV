"use client";

import { useCallback, useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useVenda } from "@/modules/venda/hooks/venda-context";
import { listarPagamentos } from "@/modules/pagamentos/api/pagamentos-api";
import { resumirPagamentos } from "@/modules/pagamentos/lib/centavos";
import { mapearPagamentos } from "@/modules/pagamentos/lib/mapear-pagamento";
import { obterResumoVenda } from "../api/checkout-api";

export const checkoutKeys = {
  venda: (ctrl: number, cupom: number) => ["checkout", "venda", ctrl, cupom] as const,
  pagamentos: (ctrl: number, cupom: number) => ["checkout", "pagamentos", ctrl, cupom] as const,
};

/**
 * Estado do Checkout: total e cliente (`/venda/aberta`) + pagamentos lançados (`/venda/formapagto`),
 * resumo em centavos e recarga ao voltar a conexão (evento `online`, como o legado).
 */
export function useCheckoutPagamentos() {
  const { vendaAberta, definirVenda } = useVenda();
  const ctrl = vendaAberta?.n_controlecaixa ?? 0;
  const cupom = vendaAberta?.n_codigocupom ?? 0;
  const habilitado = ctrl > 0 && cupom > 0;
  const qc = useQueryClient();

  const venda = useQuery({ queryKey: checkoutKeys.venda(ctrl, cupom), queryFn: () => obterResumoVenda(ctrl), enabled: habilitado, staleTime: 0 });
  const lista = useQuery({ queryKey: checkoutKeys.pagamentos(ctrl, cupom), queryFn: () => listarPagamentos(ctrl, cupom), enabled: habilitado, staleTime: 0 });

  const pagamentos = useMemo(() => mapearPagamentos(lista.data ?? []), [lista.data]);
  const totalCentavos = venda.data?.totalCentavos ?? 0;
  const resumo = useMemo(() => resumirPagamentos(totalCentavos, pagamentos.map((p) => p.valorCentavos)), [totalCentavos, pagamentos]);

  const recarregarPagamentos = useCallback(() => qc.invalidateQueries({ queryKey: checkoutKeys.pagamentos(ctrl, cupom) }), [qc, ctrl, cupom]);

  /** Relê total e cliente; se o cliente mudou (delivery troca o cliente), atualiza a venda do contexto. */
  const recarregarVenda = useCallback(async () => {
    const r = await qc.fetchQuery({ queryKey: checkoutKeys.venda(ctrl, cupom), queryFn: () => obterResumoVenda(ctrl), staleTime: 0 });
    if (r && vendaAberta && r.cliente.codigo && r.cliente.codigo !== vendaAberta.cliente?.codigo) {
      definirVenda({ ...vendaAberta, cliente: r.cliente });
    }
  }, [qc, ctrl, cupom, vendaAberta, definirVenda]);

  useEffect(() => {
    const aoVoltar = () => void recarregarPagamentos();
    window.addEventListener("online", aoVoltar);
    return () => window.removeEventListener("online", aoVoltar);
  }, [recarregarPagamentos]);

  const cliente = venda.data?.cliente ?? (vendaAberta?.cliente ? { documento: "", preferencia: "", ...vendaAberta.cliente } : null);

  return {
    vendaAberta,
    carregando: venda.isLoading || lista.isLoading,
    erro: venda.error ?? lista.error,
    vendaNaoEncontrada: venda.isSuccess && venda.data === null,
    pagamentos,
    resumo,
    cliente: cliente ? { codigo: cliente.codigo, nome: cliente.nome } : null,
    recarregarPagamentos,
    recarregarVenda,
    tentarNovamente: () => {
      void venda.refetch();
      void lista.refetch();
    },
  };
}
