"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { adicionarPagamento } from "@/modules/pagamentos/api/pagamentos-api";
import type { BlocosExtrasPagamento } from "@/modules/pagamentos/api/tipos";
import { trocoNaoPermitido } from "@/modules/pagamentos/lib/centavos";
import { capitalizarPalavras } from "@/modules/pagamentos/lib/formas";
import { ehDelivery } from "@/modules/pagamentos/lib/mapear-pagamento";
import { formatCentavos } from "@/shared/format";
import { mensagemErroAdicionar, montarPagamento } from "../lib/montar-pagamento";

interface Opcoes {
  nControleCaixa: number;
  nCodigoCupom: number;
  restanteCentavos: number;
  recarregarPagamentos: () => Promise<unknown>;
  recarregarVenda: () => Promise<unknown>;
}

export interface NovoPagamento {
  forma: { codigoFormaPagto: number; descricao: string; permitir_troco: string };
  valorCentavos: number;
  extras?: BlocosExtrasPagamento;
  /** Texto do toast de sucesso; padrão "<forma>: R$ x". */
  descricaoToast?: string;
}

/**
 * Um caminho só para gravar qualquer pagamento (o legado tinha um handler por cenário):
 * valida troco, monta o corpo, trata o erro de FK, recarrega a lista e, no delivery, a venda
 * (o servidor troca o cliente e soma o frete). Devolve `true` no sucesso.
 */
export function useAdicionarPagamento({ nControleCaixa, nCodigoCupom, restanteCentavos, recarregarPagamentos, recarregarVenda }: Opcoes) {
  const [processando, setProcessando] = useState(false);

  const adicionar = useCallback(
    async ({ forma, valorCentavos, extras, descricaoToast }: NovoPagamento): Promise<boolean> => {
      if (processando) return false;
      if (valorCentavos <= 0) {
        toast.error("Informe um valor maior que zero");
        return false;
      }
      if (trocoNaoPermitido(valorCentavos, restanteCentavos, forma.permitir_troco)) {
        toast.error("Valor acima do permitido", {
          description: `A forma de pagamento "${capitalizarPalavras(forma.descricao)}" não permite valor maior que o restante a pagar (R$ ${formatCentavos(restanteCentavos)})`,
        });
        return false;
      }
      setProcessando(true);
      try {
        const r = await adicionarPagamento(montarPagamento({ nControleCaixa, nCodigoCupom, codigoForma: forma.codigoFormaPagto, valorCentavos, extras }));
        if (!r?.success) {
          toast.error("Erro ao adicionar pagamento", { description: mensagemErroAdicionar(r?.msgerro) });
          return false;
        }
        toast.success("Pagamento adicionado!", { description: descricaoToast ?? `${r.str_descformapagto || forma.descricao}: R$ ${formatCentavos(valorCentavos)}` });
        await recarregarPagamentos();
        if (ehDelivery(forma.codigoFormaPagto)) await recarregarVenda().catch(() => undefined);
        return true;
      } catch (e) {
        toast.error("Erro ao adicionar pagamento", { description: e instanceof Error ? e.message : "Não foi possível conectar ao servidor" });
        return false;
      } finally {
        setProcessando(false);
      }
    },
    [processando, restanteCentavos, nControleCaixa, nCodigoCupom, recarregarPagamentos, recarregarVenda],
  );

  return { adicionar, processando };
}
