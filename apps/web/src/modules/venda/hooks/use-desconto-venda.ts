"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { CORPO_REMOVER_DESCONTO, corpoDesconto, type TipoValor } from "@/modules/carrinho/lib/desconto";
import { OPERACAO } from "@/modules/liberacao/lib/liberacao";
import type { usePedirLiberacao } from "@/modules/liberacao/hooks/use-pedir-liberacao";
import { formatReais } from "@/shared/format";
import { aplicarDesconto, mensagemErro } from "../api/venda-api";
import type { NucleoVenda } from "./use-venda-atual";

type ComLiberacao = ReturnType<typeof usePedirLiberacao>["comLiberacao"];

/**
 * Desconto/acréscimo geral (porta de `Index.tsx:720-835`): `PUT /venda/desconto` e aplicação
 * dos `totais_recalculados` + itens rateados. Acima do teto do operador, a API pede liberação
 * (operação 32) e a chamada é repetida com o `id_liberacao`.
 */
export function useDescontoVenda(n: NucleoVenda, comLiberacao: ComLiberacao) {
  const [aplicando, setAplicando] = useState(false);

  const enviar = useCallback(
    async (corpo: ReturnType<typeof corpoDesconto>, sucesso: string): Promise<boolean> => {
      const venda = n.vendaRef.current;
      if (!venda) {
        toast.error("Nenhuma venda aberta.");
        return false;
      }
      setAplicando(true);
      try {
        const ok = await n.enfileirar(async () => {
          const r = await comLiberacao(OPERACAO.DESCONTO_ACIMA_TETO, (idLiberacao) =>
            aplicarDesconto({
              n_controlecaixa: venda.n_controlecaixa,
              n_codigocupom: venda.n_codigocupom,
              ...corpo,
              ...(idLiberacao ? { id_liberacao: idLiberacao } : {}),
            }),
          );
          if (r === null) return false;
          if (!r?.success || !r.totais_recalculados) {
            toast.error(mensagemErro(r, "Erro ao aplicar desconto/acréscimo."));
            return false;
          }
          n.despachar({
            tipo: "aplicarRateio",
            totais: r.totais_recalculados,
            itens: (r.itens ?? []).map((i) => ({ n_itemproduto: i.n_itemproduto, ...i.valores })),
          });
          toast.success(sucesso);
          return true;
        });
        return ok === true;
      } finally {
        setAplicando(false);
      }
    },
    [n, comLiberacao],
  );

  const aplicar = useCallback(
    (valor: number, tipo: TipoValor, desconto: boolean) =>
      enviar(
        corpoDesconto(valor, tipo, desconto),
        `${desconto ? "Desconto" : "Acréscimo"} de ${tipo === "percentual" ? `${String(valor).replace(".", ",")}%` : `R$ ${formatReais(valor)}`} aplicado!`,
      ),
    [enviar],
  );

  const remover = useCallback(() => enviar(CORPO_REMOVER_DESCONTO, "Desconto/acréscimo removido."), [enviar]);

  return { aplicar, remover, aplicando };
}
