"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import type { TransacaoTEFCancelamento } from "@/modules/tef/components/CancelarTEFDialog";
import { usePedirLiberacao } from "@/modules/liberacao/hooks/use-pedir-liberacao";
import { OPERACAO } from "@/modules/liberacao/lib/liberacao";
import { editarPagamento, excluirPagamento } from "@/modules/pagamentos/api/pagamentos-api";
import type { EdicaoPagamento } from "@/modules/pagamentos/components/EditPaymentDialog";
import { paraReais } from "@/modules/pagamentos/lib/centavos";
import { dataComFusoParaApi } from "@/modules/pagamentos/lib/datas";
import { ehDelivery, exigeCancelamentoTEF, parcelasDoLancamento, podeExcluir, type Pagamento } from "@/modules/pagamentos/lib/mapear-pagamento";
import { formatCentavos } from "@/shared/format";

interface Opcoes {
  nControleCaixa: number;
  nCodigoCupom: number;
  pagamentos: Pagamento[];
  recarregarPagamentos: () => Promise<unknown>;
  recarregarVenda: () => Promise<unknown>;
}

/** Transação para o `CancelarTEFDialog` a partir do lançamento (valor total = parcela × nº de parcelas). */
export function transacaoParaCancelar(p: Pagamento, tamanhoGrupo: number): TransacaoTEFCancelamento {
  const parcelas = parcelasDoLancamento(p, tamanhoGrupo);
  return {
    valor: paraReais(p.valorCentavos),
    valorTotal: paraReais(p.valorCentavos * parcelas),
    nsu: p.tef.nsu,
    tef_vinculado: p.tef.tefVinculado,
    autorizacao: p.tef.autorizacao,
    bandeira: p.tef.operadora,
    adquirente: p.tef.adquirente,
    tipoPagamento: p.tef.descricaoDCP,
    dataVencimento: p.dataVencimento,
    parcelas,
    descricaoDCP: p.tef.descricaoDCP,
  };
}

/**
 * Excluir (desviando o cartão com TEF vinculado para o cancelamento no pinpad) e editar. Editar um
 * pagamento a prazo para cima do limite de crédito faz a API pedir a liberação 26 (403): a senha é
 * pedida e a edição repetida com o `id_liberacao` (`dialogoLiberacao` precisa ser renderizado).
 */
export function useRemoverEditarPagamento({ nControleCaixa, nCodigoCupom, pagamentos, recarregarPagamentos, recarregarVenda }: Opcoes) {
  const [cancelandoTEF, setCancelandoTEF] = useState<{ pagamento: Pagamento; transacao: TransacaoTEFCancelamento } | null>(null);
  const [editando, setEditando] = useState<Pagamento | null>(null);
  const [salvando, setSalvando] = useState(false);
  const liberacao = usePedirLiberacao(nControleCaixa ? { n_controlecaixa: nControleCaixa, n_codigocupom: nCodigoCupom } : null);

  const executarExclusao = useCallback(
    async (p: Pagamento) => {
      try {
        const r = await excluirPagamento({
          n_controlecaixa: nControleCaixa,
          n_codigocupom: nCodigoCupom,
          n_cod_formapagto: p.codigoForma,
          n_itemformapagto: p.itemFormaPagto,
          n_codigoareceber: p.codigoAReceber,
        });
        if (!r?.success) {
          toast.error("Erro ao remover pagamento", { description: r?.msgerro || "Não foi possível remover o pagamento" });
          return;
        }
        toast.success("Pagamento removido", { description: `${p.descricao}: R$ ${formatCentavos(p.valorCentavos)}` });
        await recarregarPagamentos();
        // O frete sai junto com o delivery: relê o total.
        if (ehDelivery(p.codigoForma)) await recarregarVenda().catch(() => undefined);
      } catch (e) {
        toast.error("Erro ao remover pagamento", { description: e instanceof Error ? e.message : "Não foi possível conectar ao servidor" });
      }
    },
    [nControleCaixa, nCodigoCupom, recarregarPagamentos, recarregarVenda],
  );

  const excluir = useCallback(
    async (p: Pagamento) => {
      if (!podeExcluir(p)) {
        toast.error("Erro ao remover pagamento", { description: "Dados do pagamento incompletos" });
        return;
      }
      if (exigeCancelamentoTEF(p)) {
        const tamanho = pagamentos.filter((x) => x.itemParcela === p.itemParcela).length;
        setCancelandoTEF({ pagamento: p, transacao: transacaoParaCancelar(p, tamanho) });
        return;
      }
      await executarExclusao(p);
    },
    [executarExclusao, pagamentos],
  );

  /**
   * TEF cancelado no pinpad e gravado: o `cancelar-transacao` (ou o evento de cancelamento) já tirou
   * o pagamento da venda na API — aqui só recarrega. Um `delete` depois daria 404.
   */
  const aoCancelarTEF = useCallback(async () => {
    const alvo = cancelandoTEF?.pagamento;
    setCancelandoTEF(null);
    if (!alvo) return;
    toast.success("Pagamento removido", { description: `${alvo.descricao}: R$ ${formatCentavos(alvo.valorCentavos)}` });
    await recarregarPagamentos();
    await recarregarVenda().catch(() => undefined);
  }, [cancelandoTEF, recarregarPagamentos, recarregarVenda]);

  const salvarEdicao = useCallback(
    async (dados: EdicaoPagamento) => {
      const p = editando;
      if (!p) return;
      setSalvando(true);
      try {
        const r = await liberacao.comLiberacao(OPERACAO.LIBERACAO_CREDITO, (idLiberacao) =>
          editarPagamento({
            N_ControleCaixa: nControleCaixa,
            N_CodigoCupom: nCodigoCupom,
            N_ItemFormaPagto: p.itemFormaPagto,
            N_CodigoAReceber: p.codigoAReceber,
            Valor: paraReais(dados.valorCentavos),
            DataVencimento: dataComFusoParaApi(dados.dataVencimento),
            NumeroDocumento: dados.numeroDocumento,
            CodContaBancaria: p.banco.codContaBancaria || null,
            ...(idLiberacao ? { id_liberacao: idLiberacao } : {}),
          }),
        );
        if (r === null) return; // operador desistiu da senha: o diálogo de edição continua aberto
        if (!r?.success) {
          toast.error("Erro ao editar pagamento", { description: r?.msgerro || "Não foi possível atualizar o pagamento" });
          return;
        }
        toast.success("Pagamento atualizado", { description: `${p.descricao}: R$ ${formatCentavos(dados.valorCentavos)}` });
        setEditando(null);
        await recarregarPagamentos();
      } catch (e) {
        toast.error("Erro ao editar pagamento", { description: e instanceof Error ? e.message : "Não foi possível conectar ao servidor" });
      } finally {
        setSalvando(false);
      }
    },
    [editando, nControleCaixa, nCodigoCupom, recarregarPagamentos, liberacao.comLiberacao],
  );

  return {
    excluir,
    cancelandoTEF: cancelandoTEF?.transacao ?? null,
    fecharCancelamentoTEF: () => setCancelandoTEF(null),
    aoCancelarTEF,
    editando,
    editar: setEditando,
    fecharEdicao: () => setEditando(null),
    salvarEdicao,
    salvando,
    /** Pedido de senha da liberação 26 (edição acima do limite de crédito). */
    dialogoLiberacao: liberacao.dialogo,
  };
}
