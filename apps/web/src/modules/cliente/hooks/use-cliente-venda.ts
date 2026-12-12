"use client";

import { useCallback, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { listarPagamentos, mensagemErro } from "@/modules/venda/api/venda-api";
import { mensagemDeFalha, type NucleoVenda } from "@/modules/venda/hooks/use-venda-atual";
import { atualizarClienteVenda } from "../api/cliente-api";
import type { ClienteSelecionado } from "../components/BuscaClienteDialog";

export const PAGAMENTOS_VENDA_KEY = ["venda", "pagamentos"] as const;

const AVISO_PAGAMENTOS = "Para trocar o cliente, primeiro remova as formas de pagamento lançadas.";

/**
 * Cliente da venda (porta de `Index.tsx:131-157` e `:1152-1194`): `GET /venda/formapagto`
 * diz se já há pagamento (aí a troca é bloqueada) e `POST /venda/cliente/atualizar` troca.
 *
 * Diferença do legado: escolher cliente sem venda aberta não se perde — fica pendente e é
 * aplicado quando a venda abre (o legado mostrava o cliente e a venda automática voltava para
 * CONSUMIDOR sem avisar).
 */
export function useClienteVenda(n: NucleoVenda) {
  const queryClient = useQueryClient();
  const venda = n.vendaAberta;
  const [pendente, setPendente] = useState<ClienteSelecionado | null>(null);
  const [buscaAberta, setBuscaAberta] = useState(false);

  const pagamentos = useQuery({
    queryKey: [...PAGAMENTOS_VENDA_KEY, venda?.n_controlecaixa ?? 0, venda?.n_codigocupom ?? 0],
    queryFn: async () => {
      const r = await listarPagamentos(venda!.n_controlecaixa, venda!.n_codigocupom);
      return r?.success ? r.data.length : 0;
    },
    enabled: !!venda,
  });
  const temPagamentos = !!venda && (pagamentos.data ?? 0) > 0;

  const trocar = useCallback(
    async (c: ClienteSelecionado, alvo = n.vendaRef.current) => {
      if (!alvo) {
        setPendente(c);
        toast.info(`Cliente ${c.codigo} - ${c.nome} será aplicado ao abrir a venda.`);
        return;
      }
      try {
        const r = await atualizarClienteVenda({ n_controlecaixa: alvo.n_controlecaixa, n_codigocupom: alvo.n_codigocupom, codigo_cliente: c.codigo });
        if (!r?.success) {
          toast.error(mensagemErro(r, "Erro ao atualizar o cliente."));
          return;
        }
        n.fixarVenda({ ...alvo, cliente: { codigo: c.codigo, nome: c.nome, documento: c.documento } });
        toast.success(r.data?.mensagem || "Cliente atualizado com sucesso!");
      } catch (e) {
        toast.error(mensagemDeFalha(e, "Erro ao conectar com o servidor para atualizar o cliente."));
      }
    },
    [n],
  );

  // Venda acabou de abrir com cliente pendente: aplica.
  useEffect(() => {
    if (!venda || !pendente) return;
    const c = pendente;
    setPendente(null);
    void trocar(c, venda);
  }, [venda, pendente, trocar]);

  /** F9 / "Buscar cliente": bloqueado com pagamento lançado. */
  const abrirBusca = useCallback(() => {
    if (temPagamentos) {
      toast.warning(AVISO_PAGAMENTOS, { duration: 5000 });
      return;
    }
    setBuscaAberta(true);
  }, [temPagamentos]);

  const atualizarPagamentos = useCallback(() => queryClient.invalidateQueries({ queryKey: PAGAMENTOS_VENDA_KEY }), [queryClient]);

  return { pendente, temPagamentos, buscaAberta, setBuscaAberta, abrirBusca, trocar, atualizarPagamentos };
}
