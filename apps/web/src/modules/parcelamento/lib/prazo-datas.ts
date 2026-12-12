import { adicionarDias, diasEntre, hojeBrasilia, somenteData } from "@/modules/pagamentos/lib/datas";

/**
 * Datas do parcelamento em "YYYY-MM-DD".
 *
 * Correção do legado: `calcularDataPorPrazo` fazia `new Date(base + "T00:00:00")` (hora LOCAL) e
 * devolvia `toISOString().split("T")[0]` (UTC) — fora do fuso de Brasília a data podia "andar" um
 * dia, e o fallback `new Date().toISOString()` dava o dia seguinte depois das 21h. Aqui a conta é
 * só de calendário, e o "hoje" é o do servidor (`data_hoje`) ou o de America/Sao_Paulo.
 */
export function dataHojeParcelamento(dataHojeServidor?: string | null, agora?: Date): string {
  return somenteData(dataHojeServidor) || hojeBrasilia(agora);
}

export const dataPorPrazo = (base: string, dias: number) => adicionarDias(base, Math.max(0, Math.round(dias || 0)));

/** Prazo (dias) entre a base e a data escolhida; nunca negativo (como o legado). */
export function prazoPorData(base: string, data: string): number {
  if (!base || !data) return 0;
  const d = diasEntre(base, data);
  return Number.isNaN(d) ? 0 : Math.max(0, d);
}

/** Base das parcelas: a data da entrada quando "prazo a partir da entrada" está marcado; senão, hoje. */
export function dataBaseParcelas(p: { dataHoje: string; ativarEntrada: boolean; prazoAPartirDataEntrada: boolean; dataEntrada: string }): string {
  return p.ativarEntrada && p.prazoAPartirDataEntrada && p.dataEntrada ? p.dataEntrada : p.dataHoje;
}

export interface PreviaParcelas {
  /** Valor de cada parcela (e da entrada, quando há), em centavos. */
  valorParcelaCentavos: number;
  valorEntradaCentavos: number;
  qtdeDemais: number;
  qtdeTotal: number;
  totalCentavos: number;
}

/** Prévia do legado: com entrada, o valor é dividido em 1 + N partes iguais. */
export function previaParcelas(valorCentavos: number, qtdeParcelas: number, ativarEntrada: boolean): PreviaParcelas {
  const qtde = Math.max(1, Math.round(qtdeParcelas || 1));
  const qtdeTotal = ativarEntrada ? qtde + 1 : qtde;
  const parcela = Math.round(valorCentavos / qtdeTotal);
  return {
    valorParcelaCentavos: parcela,
    valorEntradaCentavos: ativarEntrada ? parcela : 0,
    qtdeDemais: qtde,
    qtdeTotal,
    totalCentavos: valorCentavos,
  };
}

/** "Manter o mesmo dia do mês" só vale com prazo de 30 dias (regra do legado). */
export const podeManterMesmoDia = (prazo: number) => prazo === 30;
