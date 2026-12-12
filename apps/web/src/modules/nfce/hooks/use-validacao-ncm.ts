"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { corrigirNcm, validarNcmCadastro, type CorrigirNcmResposta } from "../api/nfce-api";
import { mascararNcm, type ItemCorrigirNcm, type StatusNcm } from "../lib/ncm";

/** Atraso da validação remota depois do 8º dígito (o legado esperava 500 ms). */
export const ATRASO_VALIDACAO_MS = 500;

/**
 * NCMs digitados por item (`n_itemproduto`) e o resultado do `/nfce/validar-ncm-cadastro` de cada um.
 */
export function useValidacaoNcm(aberto: boolean) {
  const [editados, setEditados] = useState<Record<number, string>>({});
  const [status, setStatus] = useState<Record<number, StatusNcm>>({});
  const timers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    const t = timers.current;
    if (aberto) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicia a cada abertura
      setEditados({});
      setStatus({});
    }
    return () => Object.values(t).forEach(clearTimeout);
  }, [aberto]);

  const validar = useCallback(async (item: number, ncm: string) => {
    setStatus((s) => ({ ...s, [item]: { validando: true, valido: null, mensagem: "Validando NCM..." } }));
    try {
      const r = await validarNcmCadastro(ncm);
      const novo: StatusNcm = r?.success
        ? { validando: false, valido: r.data.ativo === true, mensagem: r.data.mensagem }
        : { validando: false, valido: false, mensagem: r?.msg || r?.msgErro || "Erro ao validar NCM" };
      setStatus((s) => ({ ...s, [item]: novo }));
    } catch {
      setStatus((s) => ({ ...s, [item]: { validando: false, valido: false, mensagem: "Erro ao validar NCM" } }));
    }
  }, []);

  const alterar = useCallback(
    (item: number, valor: string) => {
      const mascara = mascararNcm(valor);
      const digitos = mascara.replace(/\D/g, "");
      setEditados((e) => ({ ...e, [item]: mascara }));
      clearTimeout(timers.current[item]);
      if (digitos.length === 8) {
        timers.current[item] = setTimeout(() => void validar(item, digitos), ATRASO_VALIDACAO_MS);
      } else {
        setStatus((s) => ({ ...s, [item]: { validando: false, valido: null, mensagem: "" } }));
      }
    },
    [validar],
  );

  const salvar = useCallback((itens: ItemCorrigirNcm[]): Promise<CorrigirNcmResposta> => corrigirNcm({ itens }), []);

  return { editados, status, alterar, salvar };
}
