"use client";

import { useCallback } from "react";
import { toast } from "sonner";
import { buscarTransacaoPorNsu, cancelarTransacao } from "../api/agente-tef";
import { reimprimirComprovante } from "../api/tef-api";
import { somenteDigitosNsu } from "../lib/nsu";
import type { EstadoPainelTEF } from "./use-pinpad-tef";
import { useRegistrarEventoTef } from "./use-eventos-tef";
import { useTravaOperacao } from "./use-trava-operacao";

interface Opcoes {
  token: string | null;
  atualizarPainel: (estado: EstadoPainelTEF, mensagem: string) => void;
}

/**
 * Reimpressão e cancelamento por NSU do Administrativo TEF (TEFAdminDialog.tsx:498-558,
 * 606-680). Diferença: o cancelamento agora é registrado no backend (`POST /tef/eventos`).
 * Devolvem `true` em sucesso (o diálogo volta ao menu).
 */
export function useTEFReimpressaoCancelamento({ token, atualizarPainel }: Opcoes) {
  const registrarEvento = useRegistrarEventoTef();
  const { ocupado, executar } = useTravaOperacao();

  const reimprimirPorNsu = useCallback(
    (nsuDigitado: string) =>
      executar(async () => {
        const nsu = somenteDigitosNsu(nsuDigitado);
        if (!nsu) return void toast.error("Informe o número do NSU");
        if (!token) return void toast.error("TEF não está conectado. Aguarde a conexão.");
        atualizarPainel("processando", "Buscando transação...");
        const busca = await buscarTransacaoPorNsu(token, nsu);
        if (!busca.ok) {
          atualizarPainel("erro", busca.mensagem);
          toast.error(busca.mensagem);
          return false;
        }
        atualizarPainel("processando", "Enviando para impressão...");
        try {
          const r = await reimprimirComprovante({ tef_nsu: nsu, tef_payload: busca.dados });
          if (!r.ok) {
            atualizarPainel("erro", r.mensagem);
            toast.error(r.mensagem);
            return false;
          }
        } catch {
          atualizarPainel("erro", "Erro de comunicação");
          toast.error("Erro ao reimprimir comprovante");
          return false;
        }
        await registrarEvento({
          tipo_evento: "REIMPRESSAO",
          origem: "ADMINISTRATIVO",
          sucesso: true,
          tef_nsu: nsu,
          valor: (busca.dados.amount ?? 0) / 100,
          mensagem: "Reimpressão por NSU",
        });
        atualizarPainel("sucesso", "Comprovante enviado para impressão!");
        toast.success("Comprovante reimpresso com sucesso!");
        return true;
      }),
    [executar, token, atualizarPainel, registrarEvento],
  );

  const cancelarPorNsu = useCallback(
    (nsuDigitado: string) =>
      executar(async () => {
        const nsu = somenteDigitosNsu(nsuDigitado);
        if (!nsu) return void toast.error("Informe o número do NSU");
        if (!token) return void toast.error("TEF não está conectado. Aguarde a conexão.");
        atualizarPainel("processando", "Cancelando transação...");
        const r = await cancelarTransacao(token, nsu, {
          nsuNoveDigitos: true,
          onStatus: (_s, m) => atualizarPainel("processando", m),
        });
        const charge = r.ok ? r.dados.resposta.charge : null;
        await registrarEvento({
          tipo_evento: "CANCELAMENTO",
          origem: "ADMINISTRATIVO",
          sucesso: r.ok,
          tef_nsu: nsu,
          valor: charge?.amount !== undefined ? charge.amount / 100 : undefined,
          mensagem: r.ok ? (r.dados.jaCancelada ? "Transação já estava cancelada" : "Cancelamento administrativo") : r.mensagem,
          tef_payload: r.ok ? r.dados.resposta : r.resposta,
        });
        if (!r.ok) {
          atualizarPainel("erro", r.mensagem);
          toast.error(r.mensagem);
          return false;
        }
        atualizarPainel("processando", "Enviando comprovante...");
        let impresso = false;
        try {
          const imp = await reimprimirComprovante({ tef_nsu: nsu, tef_payload: (charge ?? {}) as Record<string, unknown> });
          impresso = imp.ok;
        } catch {
          impresso = false;
        }
        if (impresso) {
          atualizarPainel("sucesso", "Transação cancelada com sucesso!");
          toast.success("Transação cancelada com sucesso!");
        } else {
          atualizarPainel("sucesso", "Cancelada! (Erro ao imprimir comprovante)");
          toast.warning("Transação cancelada, mas houve erro ao imprimir comprovante");
        }
        return true;
      }),
    [executar, token, atualizarPainel, registrarEvento],
  );

  return { ocupado, reimprimirPorNsu, cancelarPorNsu };
}
