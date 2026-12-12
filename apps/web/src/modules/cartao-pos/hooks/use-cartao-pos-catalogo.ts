"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { listarAdquirentes, listarBandeiras, listarPlano } from "../api/cartao-pos-api";
import { opcoesDoPlano, parcelasDoPlano, type OpcaoPagamentoPOS } from "../lib/opcoes";

const CINCO_MIN = 5 * 60 * 1000;

/** Adquirentes, bandeiras do adquirente e plano (bandeira + adquirente), com cache de 5 min como no legado. */
export function useCartaoPOSCatalogo(params: { aberto: boolean; adquirenteId: string | null; bandeiraId: string | null; opcao: OpcaoPagamentoPOS }) {
  const { aberto, adquirenteId, bandeiraId, opcao } = params;
  const adquirentes = useQuery({ queryKey: ["cartao-pos", "adquirentes"], queryFn: listarAdquirentes, staleTime: CINCO_MIN, enabled: aberto });
  const bandeiras = useQuery({
    queryKey: ["cartao-pos", "bandeiras", adquirenteId],
    queryFn: () => listarBandeiras(adquirenteId ?? ""),
    enabled: aberto && !!adquirenteId,
    staleTime: CINCO_MIN,
  });
  const plano = useQuery({
    queryKey: ["cartao-pos", "plano", bandeiraId, adquirenteId],
    queryFn: () => listarPlano(bandeiraId ?? "", adquirenteId ?? ""),
    enabled: aberto && !!adquirenteId && !!bandeiraId,
    staleTime: CINCO_MIN,
  });

  const opcoes = useMemo(() => opcoesDoPlano(plano.data), [plano.data]);
  const parcelas = useMemo(() => parcelasDoPlano(plano.data, opcao), [plano.data, opcao]);
  const adquirentePadrao = useMemo(() => adquirentes.data?.find((a) => a.str_padrao === "S") ?? null, [adquirentes.data]);

  return { adquirentes, bandeiras, plano, opcoes, parcelas, adquirentePadrao };
}
