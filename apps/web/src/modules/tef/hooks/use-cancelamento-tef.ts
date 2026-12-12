"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { cancelarTransacao, type ResultadoCancelamento } from "../api/agente-tef";
import { cancelarTransacaoBackend } from "../api/tef-api";
import { tipoTransacaoCancelamento } from "../lib/opcoes";
import { comRetentativa } from "../lib/retentativa";
import { useRegistrarEventoTef } from "./use-eventos-tef";
import { usePinpadTEF } from "./use-pinpad-tef";
import { useTravaOperacao } from "./use-trava-operacao";

export interface TransacaoParaCancelar {
  valor: number;
  nsu: string;
  autorizacao?: string;
  bandeira?: string;
  parcelas?: number;
  descricaoDCP?: string;
}

/**
 * - `pronto`: aguardando o operador confirmar;
 * - `cancelando`: cancelando no pinpad (pode pedir o cartão);
 * - `gravando`: cancelado no cartão, gravando no backend;
 * - `sem-registro`: cancelado no cartão, mas o backend não gravou — tentar de novo ou prosseguir;
 * - `concluido`.
 */
export type FaseCancelamento = "pronto" | "cancelando" | "gravando" | "sem-registro" | "concluido";

interface Opcoes {
  open: boolean;
  transacao: TransacaoParaCancelar | null;
  n_controlecaixa: number;
  n_codigocupom: number;
  onCancelado: () => void;
}

/**
 * Cancelamento de um pagamento TEF a partir do Checkout (porta do `CancelarTEFDialog.tsx`):
 * `GET /v2/charge/cancelation/by-id/{nsu}` (polling, NSU sem padding, como o legado) →
 * `POST /venda/tef/cancelar-transacao` com retentativas → `onCancelado()` (quem chamou
 * exclui o pagamento com `/venda/formapagto/delete`).
 *
 * Diferença do legado: se o backend não gravar, o diálogo não segue calado — mostra o estado
 * "cancelado no cartão, sem registro", grava o evento de auditoria (`POST /tef/eventos`) e
 * deixa o operador tentar de novo ou prosseguir (o estorno no cartão já aconteceu).
 */
export function useCancelamentoTEF({ open, transacao, n_controlecaixa, n_codigocupom, onCancelado }: Opcoes) {
  const pinpad = usePinpadTEF({ ativo: open && !!transacao, tituloPadrao: "Cancelamento TEF" });
  const registrarEvento = useRegistrarEventoTef();
  const { ocupado, executar } = useTravaOperacao();
  const { atualizarPainel } = pinpad;
  const [fase, setFase] = useState<FaseCancelamento>("pronto");
  const [resultado, setResultado] = useState<ResultadoCancelamento | null>(null);
  const [erroRegistro, setErroRegistro] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    /* eslint-disable react-hooks/set-state-in-effect -- reinício a cada abertura */
    setFase("pronto");
    setResultado(null);
    setErroRegistro(null);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [open]);

  const gravar = useCallback(
    async (cancelamento: ResultadoCancelamento) => {
      if (!transacao) return;
      setFase("gravando");
      atualizarPainel("processando", "Gravando comprovante de cancelamento...");
      const charge = cancelamento.resposta.charge;
      const parcelas = charge?.installmentNumber || transacao.parcelas || 1;
      const r = await comRetentativa(() =>
        cancelarTransacaoBackend({
          N_ControleCaixa: n_controlecaixa,
          N_CodigoCupom: n_codigocupom,
          CodigoLoja: pinpad.contexto.codigoLoja ?? 1,
          origem_venda: "PDV",
          valor: transacao.valor,
          tef_nsu: transacao.nsu,
          tef_cod_autorizacao: charge?.authorizationCode || transacao.autorizacao || "",
          tef_bandeira: charge?.brand || transacao.bandeira || "",
          tef_tipo_transacao: tipoTransacaoCancelamento(transacao.descricaoDCP, transacao.parcelas || 1),
          tef_qtd_parcelas: parcelas,
          tef_payload: {
            canceled: cancelamento.resposta.canceled ?? true,
            charge: charge ?? undefined,
            errors: cancelamento.resposta.errors ?? [],
            status: cancelamento.resposta.status,
          },
        }),
      );
      if (r.ok) {
        setFase("concluido");
        atualizarPainel("sucesso", "Cancelamento finalizado!");
        toast.success(cancelamento.jaCancelada ? "Transação já cancelada anteriormente" : "Cancelamento TEF realizado com sucesso!");
        onCancelado();
        return;
      }
      setErroRegistro(r.mensagem);
      setFase("sem-registro");
      atualizarPainel("erro", `Cancelado no cartão, mas não gravado no servidor: ${r.mensagem}`);
      toast.error(`Erro ao gravar comprovante: ${r.mensagem}`);
    },
    [transacao, n_controlecaixa, n_codigocupom, pinpad.contexto.codigoLoja, atualizarPainel, onCancelado],
  );

  const cancelar = useCallback(
    () =>
      executar(async () => {
        if (fase !== "pronto") return;
        const token = pinpad.token;
        if (!token || !pinpad.conectado) return void toast.error("Pinpad não conectado. Aguarde ou reconecte.");
        if (!transacao?.nsu) return void toast.error("NSU da transação não encontrado.");
        setFase("cancelando");
        atualizarPainel("processando", "Enviando cancelamento para o TEF...");
        const r = await cancelarTransacao(token, transacao.nsu, { onStatus: (_s, m) => atualizarPainel("processando", m) });
        if (!r.ok) {
          setFase("pronto");
          atualizarPainel("erro", r.mensagem);
          toast.error(`Cancelamento não realizado: ${r.mensagem}`);
          return;
        }
        setResultado(r.dados);
        await gravar(r.dados);
      }),
    [executar, fase, pinpad.token, pinpad.conectado, transacao, atualizarPainel, gravar],
  );

  const tentarGravarDeNovo = useCallback(
    () =>
      executar(async () => {
        if (fase === "sem-registro" && resultado) await gravar(resultado);
      }),
    [executar, fase, resultado, gravar],
  );

  /** Backend fora: registra a auditoria pela rota de eventos e segue (o cartão já foi estornado). */
  const prosseguirSemRegistro = useCallback(
    () =>
      executar(async () => {
        if (fase !== "sem-registro" || !transacao) return;
        await registrarEvento({
          tipo_evento: "CANCELAMENTO",
          origem: "CHECKOUT",
          sucesso: true,
          tef_nsu: transacao.nsu,
          valor: transacao.valor,
          mensagem: `Cancelado no cartão sem gravação em /venda/tef/cancelar-transacao: ${erroRegistro ?? ""}`.trim(),
          N_ControleCaixa: n_controlecaixa,
          N_CodigoCupom: n_codigocupom,
          tef_payload: resultado?.resposta,
        });
        toast.warning("Cancelamento TEF feito no cartão, mas não gravado no servidor (registrado para auditoria).");
        setFase("concluido");
        onCancelado();
      }),
    [executar, fase, transacao, registrarEvento, erroRegistro, n_controlecaixa, n_codigocupom, resultado, onCancelado],
  );

  const podeFechar = !ocupado && (fase === "pronto" || fase === "concluido");

  return { pinpad, fase, ocupado, podeFechar, erroRegistro, cancelar, tentarGravarDeNovo, prosseguirSemRegistro };
}
