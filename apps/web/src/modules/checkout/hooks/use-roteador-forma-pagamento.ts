"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { consultarPrazo } from "@/modules/pagamentos/api/pagamentos-api";
import type { DadosPrazo, FormaPagamento } from "@/modules/pagamentos/api/tipos";
import { CLIENTE_CONSUMIDOR, capitalizarPalavras, exigeClienteCadastrado, rotaDaForma, type RotaForma } from "@/modules/pagamentos/lib/formas";

export interface DialogoForma {
  rota: RotaForma;
  forma: FormaPagamento;
}

interface Opcoes {
  codigoCliente: string | undefined;
  restanteCentavos: number;
  bloqueado: boolean;
  onBuscarCliente?: () => void;
  /** "R" no dinheiro: lança o restante direto, sem abrir o diálogo. */
  pagarRestanteDireto: (forma: FormaPagamento) => void;
}

/**
 * Mapa código → diálogo (1 valor, 7 cupom, 103/17 delivery, 601 POS, 602 TEF, demais
 * parcelamento), cliente obrigatório e consulta do prazo padrão antes do parcelamento.
 */
export function useRoteadorFormaPagamento({ codigoCliente, restanteCentavos, bloqueado, onBuscarCliente, pagarRestanteDireto }: Opcoes) {
  const [dialogo, setDialogo] = useState<DialogoForma | null>(null);
  const [dadosPrazo, setDadosPrazo] = useState<DadosPrazo | null>(null);
  const [consultandoPrazo, setConsultandoPrazo] = useState(false);

  const abrirParcelamento = useCallback(
    async (forma: FormaPagamento) => {
      setConsultandoPrazo(true);
      setDadosPrazo(null);
      try {
        const r = await consultarPrazo({ n_cod_forma_pagto: forma.codigoFormaPagto, str_codigocliente: codigoCliente || CLIENTE_CONSUMIDOR });
        if (r?.success) setDadosPrazo(r.data);
      } catch {
        toast.warning("Aviso", { description: "Não foi possível consultar o prazo padrão. Os campos serão preenchidos com valores iniciais." });
      } finally {
        setConsultandoPrazo(false);
        setDialogo({ rota: "parcelamento", forma });
      }
    },
    [codigoCliente],
  );

  /** `rapido` = botão "R" (pagar o restante). */
  const selecionar = useCallback(
    (forma: FormaPagamento, rapido = false) => {
      if (bloqueado || consultandoPrazo) return;
      if (restanteCentavos <= 0) {
        toast.info("Pagamento completo", { description: "Não há valor restante a receber." });
        return;
      }
      const rota = rotaDaForma(forma.codigoFormaPagto);
      // POS e TEF não passam pela checagem de cliente, como no legado.
      if (rota !== "cartao-pos" && rota !== "cartao-tef" && exigeClienteCadastrado(forma, codigoCliente)) {
        toast.error("Cliente obrigatório", { description: `A forma de pagamento "${capitalizarPalavras(forma.descricao)}" requer a seleção de um cliente cadastrado.` });
        if (onBuscarCliente) setTimeout(onBuscarCliente, 500);
        return;
      }
      if (rota === "parcelamento") {
        void abrirParcelamento(forma);
        return;
      }
      if (rota === "valor" && rapido) {
        pagarRestanteDireto(forma);
        return;
      }
      setDialogo({ rota, forma });
    },
    [bloqueado, consultandoPrazo, restanteCentavos, codigoCliente, onBuscarCliente, abrirParcelamento, pagarRestanteDireto],
  );

  return { dialogo, fechar: () => setDialogo(null), selecionar, dadosPrazo, consultandoPrazo };
}
