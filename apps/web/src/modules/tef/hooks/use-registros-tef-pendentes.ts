"use client";

import { useSyncExternalStore } from "react";
import {
  CHAVE_REGISTRO_PENDENTE,
  EVENTO_REGISTRO_PENDENTE,
  listarRegistrosPendentes,
  type RegistroTefPendente,
} from "../lib/registro-pendente";

function assinar(aviso: () => void) {
  const aoArmazenar = (e: StorageEvent) => {
    if (e.key === null || e.key === CHAVE_REGISTRO_PENDENTE) aviso();
  };
  window.addEventListener(EVENTO_REGISTRO_PENDENTE, aviso);
  window.addEventListener("storage", aoArmazenar);
  return () => {
    window.removeEventListener(EVENTO_REGISTRO_PENDENTE, aviso);
    window.removeEventListener("storage", aoArmazenar);
  };
}

const lerBruto = () => (typeof window === "undefined" ? "[]" : (window.localStorage.getItem(CHAVE_REGISTRO_PENDENTE) ?? "[]"));

/**
 * Transações TEF APROVADAS no cartão e ainda não registradas nesta venda (o `CartaoTEFDialog`
 * as guarda até registrar ou desfazer). O checkout (WEB-2) deve bloquear o fechamento da venda
 * enquanto a lista não estiver vazia e reabrir o Cartão TEF para resolver.
 */
export function useRegistrosTefPendentes(venda: { n_controlecaixa: number; n_codigocupom: number } | null): RegistroTefPendente[] {
  const bruto = useSyncExternalStore(assinar, lerBruto, () => "[]");
  if (!venda || bruto === "[]") return [];
  return listarRegistrosPendentes().filter(
    (r) => Number(r.requisicao.N_ControleCaixa) === venda.n_controlecaixa && Number(r.requisicao.N_CodigoCupom) === venda.n_codigocupom,
  );
}
