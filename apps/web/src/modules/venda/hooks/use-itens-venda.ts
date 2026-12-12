"use client";

import { useCallback } from "react";
import { toast } from "sonner";
import type { ProdutoPdv } from "@easypdv/shared";
import { itemAtivoDoProduto, type ItemCarrinho } from "@/modules/carrinho/lib/carrinho";
import { lerPesoBalanca } from "@/modules/produtos/api/produtos-api";
import { OPERACAO } from "@/modules/liberacao/lib/liberacao";
import type { usePedirLiberacao } from "@/modules/liberacao/hooks/use-pedir-liberacao";
import { adicionarItem, atualizarItem, mensagemErro } from "../api/venda-api";
import { fotoDoProduto, mapItemVenda } from "../lib/mapeamentos";
import type { NucleoVenda } from "./use-venda-atual";

type ComLiberacao = ReturnType<typeof usePedirLiberacao>["comLiberacao"];

const fmt = (q: number) => q.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

/**
 * Itens da venda (porta de `Index.tsx:328-714`): adicionar (abre a venda no 1º item, como o
 * legado; soma no item ativo do mesmo produto via PUT), alterar quantidade e estornar.
 * Estorno/alteração pedem a senha (operação 31) quando a API exigir liberação.
 */
export function useItensVenda(n: NucleoVenda, comLiberacao: ComLiberacao, nControleCaixa: number | undefined) {
  const adicionar = useCallback(
    (produto: ProdutoPdv, quantidade: number, pesar: boolean) =>
      n.enfileirar(async () => {
        if (!nControleCaixa) {
          toast.error("Caixa não está aberto. Abra o caixa antes de adicionar produtos.");
          return;
        }
        const venda = n.vendaRef.current ?? (await n.novaVenda(true));
        if (!venda) return;

        let qtd = quantidade;
        if (pesar) {
          const peso = await lerPesoBalanca();
          if (!peso?.success || !(peso.peso > 0)) {
            toast.error(peso?.success ? "Balança sem peso. Coloque o produto e tente de novo." : peso?.erro || "Erro ao ler a balança.");
            return;
          }
          qtd = peso.peso;
        }

        const info = { unidade: produto.unidade, foto: fotoDoProduto(produto) };
        const existente = itemAtivoDoProduto(n.carrinhoRef.current.itens, produto.codigoProduto);
        const r = existente
          ? await atualizarItem({
              n_controlecaixa: venda.n_controlecaixa,
              n_codigocupom: venda.n_codigocupom,
              n_itemproduto: existente.n_itemproduto,
              n_codigoproduto: produto.codigoProduto,
              quantidade: Math.round((existente.quantidade + qtd) * 1000) / 1000,
              preco: 0,
              estorno: "N",
            })
          : await adicionarItem({
              n_controlecaixa: venda.n_controlecaixa,
              n_codigocupom: venda.n_codigocupom,
              n_codigoproduto: produto.codigoProduto,
              quantidade: qtd,
            });
        if (!r?.success || !r.item) {
          toast.error(mensagemErro(r, "Erro ao adicionar o item."));
          return;
        }
        n.despachar({ tipo: "aplicarItem", item: mapItemVenda(r.item, info), totais: r.totais });
        toast.success(
          existente
            ? `Quantidade atualizada: ${fmt(r.item.valores.quantidade)}x ${r.item.str_descricao}`
            : `${fmt(r.item.valores.quantidade)}x ${r.item.str_descricao} adicionado`,
        );
      }),
    [n, nControleCaixa],
  );

  const estornar = useCallback(
    (item: ItemCarrinho) =>
      n.enfileirar(async () => {
        const venda = n.vendaRef.current;
        if (!venda) return void toast.error("Nenhuma venda aberta.");
        const r = await comLiberacao(OPERACAO.ESTORNAR_ITEM, (idLiberacao) =>
          atualizarItem({
            n_controlecaixa: venda.n_controlecaixa,
            n_codigocupom: venda.n_codigocupom,
            n_itemproduto: item.n_itemproduto,
            n_codigoproduto: item.n_codigoproduto,
            quantidade: 0,
            preco: 0,
            estorno: "S",
            ...(idLiberacao ? { id_liberacao: idLiberacao } : {}),
          }),
        );
        if (r === null) return; // desistiu da liberação
        if (!r?.success) return void toast.error(mensagemErro(r, "Erro ao estornar o item."));
        n.despachar({ tipo: "estornarItem", n_itemproduto: item.n_itemproduto, totais: r.totais });
        toast.success(`Item estornado: ${item.descricao}`);
      }),
    [n, comLiberacao],
  );

  const alterarQuantidade = useCallback(
    (item: ItemCarrinho, quantidade: number) => {
      if (quantidade <= 0) return estornar(item);
      return n.enfileirar(async () => {
        const venda = n.vendaRef.current;
        if (!venda) return void toast.error("Nenhuma venda aberta.");
        const r = await comLiberacao(OPERACAO.ESTORNAR_ITEM, (idLiberacao) =>
          atualizarItem({
            n_controlecaixa: venda.n_controlecaixa,
            n_codigocupom: venda.n_codigocupom,
            n_itemproduto: item.n_itemproduto,
            n_codigoproduto: item.n_codigoproduto,
            quantidade,
            preco: 0,
            estorno: "N",
            ...(idLiberacao ? { id_liberacao: idLiberacao } : {}),
          }),
        );
        if (r === null) return;
        if (!r?.success || !r.item) return void toast.error(mensagemErro(r, "Erro ao atualizar a quantidade."));
        n.despachar({ tipo: "aplicarItem", item: mapItemVenda(r.item, { unidade: item.unidade, foto: item.foto }), totais: r.totais });
        toast.success(`Quantidade atualizada: ${fmt(r.item.valores.quantidade)}x ${item.descricao}`);
      });
    },
    [n, comLiberacao, estornar],
  );

  return { adicionar, estornar, alterarQuantidade };
}
