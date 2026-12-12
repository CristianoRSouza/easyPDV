"use client";

import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { ApiError } from "@/shared/http/api-error";
import { verificarCredito } from "../api/parcelamento-api";

export interface DadosVerificacaoCredito {
  codigoCliente: string;
  codigoForma: number;
  valor: number;
  qtdeParcelas: number;
  totalCompra: number;
}

export interface AlertaCredito {
  mensagem: string;
  detalhes: string[];
}

/**
 * Crédito do cliente (fluxos.md §5.5): verificar → autorizado segue; não autorizado para;
 * `precisa_confirmacao` → alerta → "Liberar mediante senha" → SenhaLiberacaoDialog (operação 26).
 *
 * Diferença do legado: depois da senha o legado confirmava SEM prova da liberação; aqui o crédito
 * é reverificado com o `id_liberacao` e ele segue até o `/venda/formapagto/add` (decisoes.md item 8).
 */
export function useLiberacaoCredito(p: {
  nControleCaixa: number;
  nCodigoCupom: number;
  onAutorizado: (idLiberacao?: string) => void;
}) {
  const [verificando, setVerificando] = useState(false);
  const [alerta, setAlerta] = useState<AlertaCredito | null>(null);
  const [senhaAberta, setSenhaAberta] = useState(false);
  const ultimo = useRef<DadosVerificacaoCredito | null>(null);
  const { nControleCaixa, nCodigoCupom, onAutorizado } = p;

  const chamar = useCallback(
    async (dados: DadosVerificacaoCredito, liberacao?: { id?: string }) => {
      const idLiberacao = liberacao?.id;
      ultimo.current = dados;
      setVerificando(true);
      try {
        const r = await verificarCredito({
          str_codigocliente: dados.codigoCliente,
          n_cod_forma_pagto: dados.codigoForma,
          valor_validar: dados.valor,
          credito_abreviado: false,
          n_controlecaixa: nControleCaixa,
          n_codigocupom: nCodigoCupom,
          n_controleorcamento: 0,
          n_codigoorcamento: 0,
          qtdade_parcelas_forma_pagto: dados.qtdeParcelas,
          valor_total_compra: dados.totalCompra,
          foi_digitado_senha_liberacao_credito: !!liberacao,
          foi_digitado_senha_liberacao_credito_fp: !!liberacao,
          ...(idLiberacao ? { id_liberacao: idLiberacao } : {}),
        });
        if (!r?.success) {
          toast.error(r?.msgerro || "Não foi possível verificar o crédito.");
          return;
        }
        const { autorizado, precisa_confirmacao, mensagem, mensagens_detalhe } = r.data;
        if (!autorizado && !precisa_confirmacao) {
          toast.error(mensagem ? `Crédito não autorizado: ${mensagem}` : "Crédito não autorizado.");
          return;
        }
        if (precisa_confirmacao && !liberacao) {
          setAlerta({ mensagem, detalhes: mensagens_detalhe ?? [] });
          return;
        }
        // Autorizado (ou liberado por senha): segue com a prova da liberação, se houver.
        setAlerta(null);
        if (liberacao) toast.success("Liberação confirmada mediante senha do supervisor.");
        onAutorizado(idLiberacao);
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return;
        toast.error("Não foi possível verificar o crédito.");
      } finally {
        setVerificando(false);
      }
    },
    [nCodigoCupom, nControleCaixa, onAutorizado],
  );

  const verificar = useCallback((dados: DadosVerificacaoCredito) => chamar(dados), [chamar]);

  /** "Liberar mediante senha" no alerta. */
  const pedirSenha = useCallback(() => setSenhaAberta(true), []);

  const aoLiberar = useCallback(
    (r: { idLiberacao: number | null }) => {
      setSenhaAberta(false);
      if (!ultimo.current) return;
      // Sem id (API que não o devolve), segue sem a prova — a API registra o próprio operador.
      void chamar(ultimo.current, { id: r.idLiberacao != null ? String(r.idLiberacao) : undefined });
    },
    [chamar],
  );

  const fecharAlerta = useCallback(() => setAlerta(null), []);

  return { verificando, alerta, fecharAlerta, senhaAberta, setSenhaAberta, verificar, pedirSenha, aoLiberar };
}
