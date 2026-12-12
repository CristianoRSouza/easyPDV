"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { finalizarVenda } from "../api/checkout-api";

interface Opcoes {
  nControleCaixa: number;
  nCodigoCupom: number;
  quitado: boolean;
  /** Venda fechada no servidor: segue para o fluxo da NFC-e. */
  aoFinalizar: () => void;
}

/**
 * "Confirmar venda" (decisoes.md item 1): `POST /venda/finalizar` e depois a NFC-e. O legado
 * só limpava a tela e deixava a venda aberta no servidor. Depois de finalizada, novos cliques
 * vão direto à NFC-e.
 */
export function useFecharVenda({ nControleCaixa, nCodigoCupom, quitado, aoFinalizar }: Opcoes) {
  const [finalizada, setFinalizada] = useState(false);
  const [finalizando, setFinalizando] = useState(false);

  const confirmar = useCallback(async () => {
    if (finalizando) return;
    if (finalizada) {
      aoFinalizar();
      return;
    }
    if (!quitado) {
      toast.error("Pagamento incompleto", { description: "Os pagamentos ainda não cobrem o total da venda." });
      return;
    }
    setFinalizando(true);
    try {
      const r = await finalizarVenda({ n_controlecaixa: nControleCaixa, n_codigocupom: nCodigoCupom });
      if (!r?.success) {
        toast.error("Não foi possível finalizar a venda", { description: r?.msgerro || "Erro desconhecido" });
        return;
      }
      setFinalizada(true);
      toast.success("Venda finalizada", { description: r.troco ? `Troco: R$ ${r.troco.toFixed(2).replace(".", ",")}` : undefined });
      aoFinalizar();
    } catch (e) {
      toast.error("Não foi possível finalizar a venda", { description: e instanceof Error ? e.message : "Não foi possível conectar ao servidor" });
    } finally {
      setFinalizando(false);
    }
  }, [finalizando, finalizada, quitado, nControleCaixa, nCodigoCupom, aoFinalizar]);

  return { confirmar, finalizada, finalizando };
}
