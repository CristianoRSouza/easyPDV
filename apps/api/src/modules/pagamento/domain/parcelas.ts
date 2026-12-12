/**
 * Geração das parcelas de um lançamento (`/venda/formapagto/add`): o front manda UMA chamada e o
 * servidor gera todas (entrada, vencimentos, "manter o mesmo dia do mês"). Valores em centavos.
 */
import { diasEntre, somarDias, somarMeses } from "./datas";

export interface PedidoDeParcelas {
  valorCentavos: number;
  /** Parcelas além da entrada (o ParcelamentoDialog mostra "1x entrada + N parcelas"). */
  parcelas: number;
  ativarEntrada: boolean;
  prazoDiasEntrada: number;
  dataEntrada: string | null; // YYYY-MM-DD
  prazoDias: number; // prazo da 1ª parcela e intervalo entre as demais
  dataVencimento: string | null; // 1º vencimento (YYYY-MM-DD) já calculado pelo front
  manterMesmoDiaMes: boolean;
  hoje: string; // YYYY-MM-DD em São Paulo
}

export interface ParcelaGerada {
  numero: number; // 1..total
  entrada: boolean;
  valorCentavos: number;
  vencimento: string; // YYYY-MM-DD
  prazoDias: number; // dias de hoje até o vencimento
}

/** Divide em `n` partes iguais; os centavos que sobram vão para as primeiras. */
export function dividirEmParcelas(valorCentavos: number, n: number): number[] {
  const base = Math.floor(valorCentavos / n);
  const sobra = valorCentavos - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < sobra ? 1 : 0));
}

/**
 * Regras:
 * - Com entrada: total = 1 + `parcelas`, todas do mesmo valor (como o preview do ParcelamentoDialog).
 *   A entrada vence em `dataEntrada` (ou hoje + `prazoDiasEntrada`).
 * - 1º vencimento = `dataVencimento` (ou hoje + `prazoDias`).
 * - Demais: + `prazoDias` dias cada (30 se o prazo for 0). "Manter o mesmo dia do mês" só vale com
 *   prazo 30 (regra da tela); o front legado manda `ManterMesmoDiaMes: true` sempre (bug), por isso
 *   a API ignora a flag com outros prazos.
 */
export function gerarParcelas(p: PedidoDeParcelas): ParcelaGerada[] {
  const n = Math.max(1, Math.trunc(p.parcelas));
  const total = p.ativarEntrada ? n + 1 : n;
  const valores = dividirEmParcelas(p.valorCentavos, total);
  const vencimentos: Array<{ data: string; entrada: boolean }> = [];

  if (p.ativarEntrada) {
    vencimentos.push({ data: p.dataEntrada ?? somarDias(p.hoje, Math.max(0, p.prazoDiasEntrada)), entrada: true });
  }
  const primeiro = p.dataVencimento ?? somarDias(p.hoje, Math.max(0, p.prazoDias));
  const intervalo = p.prazoDias > 0 ? p.prazoDias : 30;
  const mesmoDia = p.manterMesmoDiaMes && p.prazoDias === 30;
  for (let k = 0; k < n; k++) {
    vencimentos.push({ data: mesmoDia ? somarMeses(primeiro, k) : somarDias(primeiro, k * intervalo), entrada: false });
  }

  return vencimentos.map((v, i) => ({
    numero: i + 1,
    entrada: v.entrada,
    valorCentavos: valores[i],
    vencimento: v.data,
    prazoDias: Math.max(0, diasEntre(p.hoje, v.data)),
  }));
}

/** Redistribui um novo valor total mantendo o número de parcelas (edição de lançamento parcelado). */
export function redistribuir(valorCentavos: number, quantidade: number): number[] {
  return dividirEmParcelas(valorCentavos, Math.max(1, quantidade));
}

/** "01/03". */
export function strParcela(numero: number, total: number): string {
  return `${String(numero).padStart(2, "0")}/${String(total).padStart(2, "0")}`;
}
