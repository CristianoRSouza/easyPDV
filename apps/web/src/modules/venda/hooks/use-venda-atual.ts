"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type { ProdutoPdv } from "@easypdv/shared";
import { ApiError } from "@/shared/http/api-error";
import { CARRINHO_VAZIO, reduzirCarrinho, type AcaoCarrinho, type EstadoCarrinho } from "@/modules/carrinho/lib/carrinho";
import { abrirNovaVenda, buscarVendaAberta, mensagemErro } from "../api/venda-api";
import { fotoDoProduto, mapItemVendaAberta, vendaDaNova, vendaDaResposta, type InfoProduto } from "../lib/mapeamentos";
import { useVenda, type VendaAberta } from "./venda-context";

export const mensagemDeFalha = (e: unknown, padrao: string) => (e instanceof ApiError ? e.message : padrao);

/**
 * Estado da venda na frente de caixa (porta de `Index.tsx:88-298`): carrinho e totais, venda
 * aberta (no contexto), recuperação via `/venda/aberta` e uma fila serial para as chamadas
 * que mexem nos itens (o legado tinha a fila só para adicionar, `Index.tsx:305-326`).
 *
 * Carrinho e venda ficam também em refs, atualizadas na hora: a fila lê o estado mais recente
 * sem esperar o React renderizar (a venda aberta automaticamente no 1º item vale para o 2º).
 */
export function useVendaAtual(nControleCaixa: number | undefined, codigoOperador: number | undefined, produtos: ProdutoPdv[]) {
  const { vendaAberta, definirVenda } = useVenda();
  const [carrinho, setCarrinho] = useState<EstadoCarrinho>(CARRINHO_VAZIO);
  const [pendentes, setPendentes] = useState(0);
  const carrinhoRef = useRef(carrinho);
  const vendaRef = useRef<VendaAberta | null>(vendaAberta);
  // O checkout (WEB-2) também pode trocar a venda do contexto (ex.: delivery muda o cliente).
  const vendaVista = useRef(vendaAberta);
  if (vendaVista.current !== vendaAberta) {
    vendaVista.current = vendaAberta;
    vendaRef.current = vendaAberta;
  }
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const produtosRef = useRef(produtos);
  produtosRef.current = produtos;

  const despachar = useCallback((acao: AcaoCarrinho) => {
    carrinhoRef.current = reduzirCarrinho(carrinhoRef.current, acao);
    setCarrinho(carrinhoRef.current);
  }, []);

  const fixarVenda = useCallback(
    (v: VendaAberta | null) => {
      vendaRef.current = v;
      definirVenda(v);
    },
    [definirVenda],
  );

  const infoProduto = useCallback((codigo: number): InfoProduto => {
    const p = produtosRef.current.find((x) => x.codigoProduto === codigo);
    return p ? { unidade: p.unidade, foto: fotoDoProduto(p) } : {};
  }, []);

  /** Executa `tarefa` depois das anteriores; erros não travam a fila. */
  const enfileirar = useCallback(<T,>(tarefa: () => Promise<T>): Promise<T | undefined> => {
    setPendentes((n) => n + 1);
    const execucao = fila.current.then(tarefa).catch((e: unknown) => {
      toast.error(mensagemDeFalha(e, "Erro ao comunicar com o servidor do PDV."));
      return undefined;
    });
    fila.current = execucao.finally(() => setPendentes((n) => n - 1));
    return execucao;
  }, []);

  /** `POST /venda/aberta`: restaura venda, cliente, itens e totais. `avisar` mostra o toast de recuperação. */
  const recuperar = useCallback(
    async (avisar: boolean) => {
      if (!nControleCaixa) return;
      try {
        const r = await buscarVendaAberta(nControleCaixa);
        if (!r?.success) {
          toast.error(mensagemErro(r, "Erro ao verificar a venda em andamento."));
          return;
        }
        const venda = vendaDaResposta(r);
        if (!venda) {
          fixarVenda(null);
          despachar({ tipo: "limpar" });
          return;
        }
        fixarVenda(venda);
        const itens = r.venda.Success ? r.venda.Itens.map((i) => mapItemVendaAberta(i, infoProduto(i.n_codigoproduto))) : [];
        despachar({ tipo: "substituir", itens, totais: r.totais });
        if (avisar && itens.length > 0) toast.success(`Venda #${venda.n_codigocupom} com ${itens.length} itens recuperada`);
      } catch (e) {
        toast.error(mensagemDeFalha(e, "Erro ao verificar a venda em andamento."));
      }
    },
    [nControleCaixa, fixarVenda, despachar, infoProduto],
  );

  /** `POST /venda/nova`. Devolve a venda aberta ou `null` (já avisou o erro). */
  const novaVenda = useCallback(
    async (automatica: boolean): Promise<VendaAberta | null> => {
      if (!nControleCaixa) {
        toast.error("Caixa não está aberto. Abra o caixa antes de vender.");
        return null;
      }
      const r = await abrirNovaVenda(nControleCaixa, codigoOperador);
      if (!r?.success) {
        toast.error(mensagemErro(r, "Erro ao abrir a venda."));
        return null;
      }
      const venda = vendaDaNova(r);
      fixarVenda(venda);
      despachar({ tipo: "limpar" });
      toast.success(automatica ? `Venda ${r.n_codigocupom} iniciada automaticamente!` : `Venda ${r.n_codigocupom} iniciada!`);
      return venda;
    },
    [nControleCaixa, codigoOperador, fixarVenda, despachar],
  );

  /** Fim da venda (concluída ou cancelada): tela limpa, sem venda no contexto. */
  const limpar = useCallback(() => {
    fixarVenda(null);
    despachar({ tipo: "limpar" });
  }, [fixarVenda, despachar]);

  const ocupado = pendentes > 0;
  // Objeto estável enquanto venda, carrinho e fila não mudam (callbacks e efeitos dependem dele).
  return useMemo(
    () => ({ vendaAberta, vendaRef, carrinho, carrinhoRef, ocupado, despachar, fixarVenda, infoProduto, enfileirar, recuperar, novaVenda, limpar }),
    [vendaAberta, carrinho, ocupado, despachar, fixarVenda, infoProduto, enfileirar, recuperar, novaVenda, limpar],
  );
}

export type NucleoVenda = ReturnType<typeof useVendaAtual>;
