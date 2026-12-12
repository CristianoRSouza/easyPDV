"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { DadosPrazo } from "@/modules/pagamentos/api/tipos";
import { useValorCentavos } from "@/modules/pagamentos/hooks/use-valor-centavos";
import type { EstadoParcelamento } from "../lib/montar-confirmacao";
import { dataBaseParcelas, dataHojeParcelamento, dataPorPrazo, podeManterMesmoDia, prazoPorData, previaParcelas } from "../lib/prazo-datas";

export type PassoParcelamento = 1 | 2 | 3;

export interface CamposParcelamento {
  ativarEntrada: boolean;
  prazoEntrada: number;
  dataEntrada: string;
  prazoAPartirDataEntrada: boolean;
  qtdeParcelas: number;
  prazo: number;
  dataPrimeiroVencimento: string;
  contaEmpresa: string;
  manterMesmoDiaMes: boolean;
}

function camposIniciais(dadosPrazo: DadosPrazo | null): { campos: CamposParcelamento; dataHoje: string } {
  const dataHoje = dataHojeParcelamento(dadosPrazo?.data_hoje);
  const prazo = dadosPrazo?.prazo ?? 28;
  return {
    dataHoje,
    campos: {
      ativarEntrada: false,
      prazoEntrada: 0,
      dataEntrada: dataHoje,
      prazoAPartirDataEntrada: false,
      qtdeParcelas: dadosPrazo?.qtde_parcelas ?? 1,
      prazo,
      dataPrimeiroVencimento: dataPorPrazo(dataHoje, prazo),
      contaEmpresa: "",
      manterMesmoDiaMes: false,
    },
  };
}

/** Estado do wizard Valor → Entrada → Parcelas (telas.md §3.3), reiniciado a cada abertura. */
export function useParcelamentoForm(open: boolean, restanteCentavos: number, dadosPrazo: DadosPrazo | null) {
  const valor = useValorCentavos(restanteCentavos, open);
  const [passo, setPasso] = useState<PassoParcelamento>(1);
  const [{ campos, dataHoje }, setTudo] = useState(() => camposIniciais(dadosPrazo));

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicia a cada abertura, como o legado
      setPasso(1);
      setTudo(camposIniciais(dadosPrazo));
    }
  }, [open, dadosPrazo]);

  const atualizar = useCallback((fn: (c: CamposParcelamento) => CamposParcelamento) => {
    setTudo((t) => ({ ...t, campos: fn(t.campos) }));
  }, []);

  const base = (c: CamposParcelamento) => dataBaseParcelas({ dataHoje, ...c });

  const acoes = {
    setAtivarEntrada: (v: boolean) =>
      atualizar((c) => {
        const novo = { ...c, ativarEntrada: v, prazoAPartirDataEntrada: v ? c.prazoAPartirDataEntrada : false };
        return { ...novo, dataPrimeiroVencimento: dataPorPrazo(base(novo), novo.prazo) };
      }),
    setPrazoEntrada: (dias: number) => atualizar((c) => ({ ...c, prazoEntrada: Math.max(0, dias), dataEntrada: dataPorPrazo(dataHoje, dias) })),
    setDataEntrada: (data: string) =>
      atualizar((c) => {
        const novo = { ...c, dataEntrada: data, prazoEntrada: prazoPorData(dataHoje, data) };
        return novo.prazoAPartirDataEntrada ? { ...novo, dataPrimeiroVencimento: dataPorPrazo(base(novo), novo.prazo) } : novo;
      }),
    setPrazoAPartirEntrada: (v: boolean) =>
      atualizar((c) => {
        const novo = { ...c, prazoAPartirDataEntrada: v };
        return { ...novo, dataPrimeiroVencimento: dataPorPrazo(base(novo), novo.prazo) };
      }),
    setQtdeParcelas: (n: number) => atualizar((c) => ({ ...c, qtdeParcelas: Math.min(99, Math.max(1, Math.round(n) || 1)) })),
    /** Como o legado: prazo vazio/zero volta para 28; fora de 30 desmarca "mesmo dia do mês". */
    setPrazo: (dias: number) =>
      atualizar((c) => {
        const prazo = Math.round(dias) || 28;
        return { ...c, prazo, dataPrimeiroVencimento: dataPorPrazo(base(c), prazo), manterMesmoDiaMes: podeManterMesmoDia(prazo) ? c.manterMesmoDiaMes : false };
      }),
    setDataPrimeiroVencimento: (data: string) =>
      atualizar((c) => {
        const prazo = prazoPorData(base(c), data);
        return { ...c, dataPrimeiroVencimento: data, prazo, manterMesmoDiaMes: podeManterMesmoDia(prazo) ? c.manterMesmoDiaMes : false };
      }),
    setContaEmpresa: (conta: string) => atualizar((c) => ({ ...c, contaEmpresa: conta })),
    setManterMesmoDiaMes: (v: boolean) => atualizar((c) => ({ ...c, manterMesmoDiaMes: v && podeManterMesmoDia(c.prazo) })),
  };

  const previa = useMemo(() => previaParcelas(valor.centavos, campos.qtdeParcelas, campos.ativarEntrada), [valor.centavos, campos.qtdeParcelas, campos.ativarEntrada]);

  const estado: EstadoParcelamento = {
    valorCentavos: valor.centavos,
    ativarEntrada: campos.ativarEntrada,
    prazoEntrada: campos.prazoEntrada,
    dataEntrada: campos.dataEntrada,
    qtdeParcelas: campos.qtdeParcelas,
    prazo: campos.prazo,
    dataPrimeiroVencimento: campos.dataPrimeiroVencimento,
    contaEmpresa: campos.contaEmpresa,
    manterMesmoDiaMes: campos.manterMesmoDiaMes,
  };

  return { valor, passo, setPasso, campos, dataHoje, previa, estado, ...acoes };
}

export type ParcelamentoForm = ReturnType<typeof useParcelamentoForm>;
