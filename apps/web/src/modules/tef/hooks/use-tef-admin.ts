"use client";

import { useCallback, useEffect } from "react";
import { toast } from "sonner";
import { reenviarFilaEventos, useRegistrarEventoTef } from "./use-eventos-tef";
import { usePinpadTEF } from "./use-pinpad-tef";
import { useTEFPendentes } from "./use-tef-pendentes";
import { useTEFReimpressaoCancelamento } from "./use-tef-reimpressao-cancelamento";
import { useTravaOperacao } from "./use-trava-operacao";

/**
 * Estado do Administrativo TEF: pinpad compartilhado, pendentes, reimpressão/cancelamento
 * por NSU, carga de tabelas e desativação. Carga e desativação também viram evento
 * (`POST /tef/eventos`, decisoes.md item 7).
 */
export function useTEFAdmin(open: boolean) {
  const pinpad = usePinpadTEF({ ativo: open, mensagemInicial: "Aguardando conexão com o terminal..." });
  const { atualizarPainel } = pinpad;
  const registrarEvento = useRegistrarEventoTef();
  const pendentes = useTEFPendentes({ token: pinpad.token, origem: "ADMINISTRATIVO", atualizarPainel });
  const porNsu = useTEFReimpressaoCancelamento({ token: pinpad.token, atualizarPainel });
  const { ocupado, executar } = useTravaOperacao();

  // Ao abrir, tenta reenviar eventos de auditoria que ficaram na fila local.
  useEffect(() => {
    if (open) void reenviarFilaEventos();
  }, [open]);

  const carregarTabelas = useCallback(
    () =>
      executar(async () => {
        const r = await pinpad.carregarTabelas();
        await registrarEvento({ tipo_evento: "CARGA_TABELAS", origem: "ADMINISTRATIVO", sucesso: r.ok, mensagem: r.mensagem });
        if (r.ok) toast.success("Carga de tabelas concluída com sucesso!");
        else toast.error(r.mensagem);
      }),
    [executar, pinpad, registrarEvento],
  );

  const desativar = useCallback(
    () =>
      executar(async () => {
        if (!pinpad.token) return void toast.error("TEF não está conectado");
        const r = await pinpad.desativar();
        await registrarEvento({
          tipo_evento: "DESATIVACAO",
          origem: "ADMINISTRATIVO",
          sucesso: r.ok,
          mensagem: r.ok ? "Terminal TEF desativado" : r.mensagem,
        });
        if (r.ok) toast.success("Terminal TEF desativado!");
        else toast.error(r.mensagem);
      }),
    [executar, pinpad, registrarEvento],
  );

  return {
    pinpad,
    pendentes,
    porNsu,
    carregarTabelas,
    desativar,
    ocupado: ocupado || pendentes.ocupado || porNsu.ocupado,
  };
}
