"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import type { ChargeAgenteTef } from "@easypdv/shared";
import { confirmarTransacao, desfazerTransacao, listarPendentes } from "../api/agente-tef";
import { reimprimirComprovante } from "../api/tef-api";
import { nsuDaTransacao } from "../lib/nsu";
import type { EstadoPainelTEF } from "./use-pinpad-tef";
import { useRegistrarEventoTef } from "./use-eventos-tef";
import { useTravaOperacao } from "./use-trava-operacao";

interface Opcoes {
  token: string | null;
  origem: "ADMINISTRATIVO" | "CHECKOUT";
  atualizarPainel: (estado: EstadoPainelTEF, mensagem: string) => void;
  /** Venda aberta, quando houver (vai no evento para auditoria). */
  venda?: { n_controlecaixa: number; n_codigocupom: number } | null;
}

export type AcaoPendente = "confirmar" | "desfazer";

/**
 * Transações aprovadas no agente e ainda não confirmadas (`GET /v2/charge/pending`), com as
 * ações confirmar / desfazer / reimprimir. Toda confirmação, desfazimento e reimpressão é
 * registrada no backend (`POST /tef/eventos`, decisoes.md item 7) — o legado não registrava.
 */
export function useTEFPendentes({ token, origem, atualizarPainel, venda }: Opcoes) {
  const [pendentes, setPendentes] = useState<ChargeAgenteTef[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [consultado, setConsultado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const registrarEvento = useRegistrarEventoTef();
  const { ocupado, executar } = useTravaOperacao();

  const dadosVenda = venda ? { N_ControleCaixa: venda.n_controlecaixa, N_CodigoCupom: venda.n_codigocupom } : {};

  const listar = useCallback(
    async (silencioso = false) => {
      if (!token) {
        if (!silencioso) toast.error("TEF não está conectado. Aguarde a conexão.");
        return null;
      }
      setCarregando(true);
      if (!silencioso) atualizarPainel("processando", "Buscando transações pendentes...");
      const r = await listarPendentes(token);
      setCarregando(false);
      setConsultado(true);
      if (r.ok) {
        setPendentes(r.dados);
        setErro(null);
        if (!silencioso || r.dados.length) atualizarPainel(r.dados.length ? "aguardando" : "sucesso", `${r.dados.length} transação(ões) pendente(s) encontrada(s)`);
        return r.dados;
      }
      setErro(r.mensagem);
      atualizarPainel("erro", r.mensagem);
      if (!silencioso) toast.error(r.mensagem);
      return null;
    },
    [token, atualizarPainel],
  );

  const confirmar = useCallback(
    (t: ChargeAgenteTef) =>
      executar(async () => {
        const nsu = nsuDaTransacao(t);
        if (!token) return void toast.error("TEF não está conectado");
        if (!nsu) return void toast.error("NSU da transação não encontrado");
        atualizarPainel("processando", "Confirmando transação...");
        const r = await confirmarTransacao(token, nsu);
        await registrarEvento({
          tipo_evento: "CONFIRMACAO",
          origem,
          sucesso: r.ok,
          tef_nsu: nsu,
          valor: (t.amount ?? 0) / 100,
          mensagem: r.ok ? "Transação pendente confirmada" : r.mensagem,
          tef_payload: { charge: t, resposta: r.ok ? r.dados : r.resposta },
          ...dadosVenda,
        });
        if (r.ok) {
          atualizarPainel("sucesso", "Transação confirmada com sucesso!");
          toast.success("Transação confirmada!");
          await listar(true);
        } else {
          atualizarPainel("erro", r.mensagem);
          toast.error(r.mensagem);
        }
        return r.ok;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [executar, token, origem, atualizarPainel, registrarEvento, listar, venda?.n_controlecaixa, venda?.n_codigocupom],
  );

  const desfazer = useCallback(
    (t: ChargeAgenteTef) =>
      executar(async () => {
        const nsu = nsuDaTransacao(t);
        if (!token) return void toast.error("TEF não está conectado");
        if (!nsu) return void toast.error("NSU da transação não encontrado");
        atualizarPainel("processando", "Iniciando desfazimento...");
        const r = await desfazerTransacao(token, nsu, { onStatus: (_s, m) => atualizarPainel("processando", m) });
        await registrarEvento({
          tipo_evento: "DESFAZIMENTO",
          origem,
          sucesso: r.ok,
          tef_nsu: nsu,
          valor: (t.amount ?? 0) / 100,
          mensagem: r.ok ? (r.dados.jaCancelada ? "Transação já estava cancelada" : "Transação pendente desfeita") : r.mensagem,
          tef_payload: { charge: t, resposta: r.ok ? r.dados.resposta : r.resposta },
          ...dadosVenda,
        });
        if (r.ok) {
          atualizarPainel("sucesso", "Transação desfeita com sucesso!");
          toast.success("Transação desfeita!");
          await listar(true);
        } else {
          atualizarPainel("erro", r.mensagem);
          toast.error(r.mensagem);
        }
        return r.ok;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [executar, token, origem, atualizarPainel, registrarEvento, listar, venda?.n_controlecaixa, venda?.n_codigocupom],
  );

  const reimprimir = useCallback(
    (t: ChargeAgenteTef) =>
      executar(async () => {
        const nsu = nsuDaTransacao(t);
        if (!nsu) return void toast.error("NSU da transação não encontrado");
        atualizarPainel("processando", "Enviando para impressão...");
        try {
          const r = await reimprimirComprovante({ tef_nsu: nsu, tef_payload: t });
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
        await registrarEvento({ tipo_evento: "REIMPRESSAO", origem, sucesso: true, tef_nsu: nsu, valor: (t.amount ?? 0) / 100, mensagem: "Reimpressão de transação pendente", ...dadosVenda });
        atualizarPainel("sucesso", "Comprovante enviado para impressão!");
        toast.success("Comprovante reimpresso com sucesso!");
        return true;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [executar, origem, atualizarPainel, registrarEvento, venda?.n_controlecaixa, venda?.n_codigocupom],
  );

  const limpar = useCallback(() => {
    setPendentes([]);
    setConsultado(false);
    setErro(null);
  }, []);

  return { pendentes, carregando, consultado, erro, ocupado, listar, confirmar, desfazer, reimprimir, limpar };
}
