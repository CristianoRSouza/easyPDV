/**
 * Contas da NFC-e em CENTAVOS inteiros: rateio de desconto/acréscimo/frete nos itens, base e valor
 * do ICMS por item e totais do grupo ICMSTot. Funções puras.
 *
 * Interpretação do contrato `VendaLeituraService.obterParaFiscal` (api-convencoes.md):
 *  - `item.totalCentavos` é o total BRUTO do item (vProd = quantidade × unitário);
 *  - `item.discountCentavos` é o desconto geral já rateado no item (vDesc);
 *  - `item.surchargeCentavos` (opcional) é o acréscimo geral já rateado no item (vOutro);
 *  - o que não vier rateado por item (desconto, acréscimo) e o frete são rateados aqui pelo vProd.
 */

/** Alíquota interna de ICMS de SP (18%), em pontos-base (1800 = 18,00%). Ver docs/api-modulos-3.md. */
export const ALIQUOTA_ICMS_SIMULADA_BP = 1800;

export interface ItemParaTotalizar {
  totalCentavos: number;
  discountCentavos: number;
  surchargeCentavos?: number;
}

export interface TotaisDaVenda {
  discountCentavos: number;
  surchargeCentavos: number;
  freightCentavos: number;
  netCentavos: number;
  paidCentavos: number;
  changeCentavos: number;
}

export interface ItemTotalizado {
  vProd: number;
  vDesc: number;
  vOutro: number;
  vFrete: number;
  vBC: number;
  pICMSBp: number;
  vICMS: number;
  /** Valor líquido do item na nota (vProd − vDesc + vOutro + vFrete). */
  vLiquido: number;
}

export interface TotaisNfce {
  itens: ItemTotalizado[];
  vProd: number;
  vDesc: number;
  vOutro: number;
  vFrete: number;
  vBC: number;
  vICMS: number;
  vNF: number;
}

function exigirCentavos(v: number, campo: string) {
  if (!Number.isInteger(v) || v < 0) throw new Error(`${campo} deve ser um inteiro em centavos >= 0: ${v}`);
}

/**
 * Rateia `total` centavos na proporção de `pesos`, sem perder centavo: maior resto vai primeiro;
 * empate vai para o item de maior peso e, depois, para o primeiro. Pesos todos zero → partes iguais.
 */
export function ratear(total: number, pesos: number[]): number[] {
  exigirCentavos(total, "total do rateio");
  if (pesos.length === 0) {
    if (total !== 0) throw new Error("Não há itens para ratear o valor.");
    return [];
  }
  pesos.forEach((p, i) => exigirCentavos(p, `peso ${i}`));
  const soma = pesos.reduce((a, b) => a + b, 0);
  const base = soma === 0 ? pesos.map(() => 1) : pesos;
  const somaBase = soma === 0 ? pesos.length : soma;

  const partes = base.map((p) => Math.floor((total * p) / somaBase));
  let sobra = total - partes.reduce((a, b) => a + b, 0);
  const ordem = base
    .map((p, i) => ({ i, resto: (total * p) % somaBase, p }))
    .sort((a, b) => b.resto - a.resto || b.p - a.p || a.i - b.i);
  for (let k = 0; sobra > 0; k = (k + 1) % ordem.length, sobra--) partes[ordem[k].i] += 1;
  return partes;
}

/** ICMS de um item: base × alíquota, arredondado ao centavo (meio para cima). */
export function calcularIcms(baseCentavos: number, aliquotaBp: number): number {
  exigirCentavos(baseCentavos, "base do ICMS");
  if (!Number.isInteger(aliquotaBp) || aliquotaBp < 0 || aliquotaBp > 10000) throw new Error(`Alíquota inválida: ${aliquotaBp}`);
  return Math.floor((baseCentavos * aliquotaBp + 5000) / 10000);
}

/** Monta os valores fiscais de cada item e os totais da nota (ICMS00: base = valor líquido do item). */
export function totalizarNfce(itens: ItemParaTotalizar[], totais: TotaisDaVenda, aliquotaBp = ALIQUOTA_ICMS_SIMULADA_BP): TotaisNfce {
  if (itens.length === 0) throw new Error("A venda não tem itens para a NFC-e.");
  itens.forEach((it, i) => {
    exigirCentavos(it.totalCentavos, `item ${i + 1}: total`);
    exigirCentavos(it.discountCentavos, `item ${i + 1}: desconto`);
    exigirCentavos(it.surchargeCentavos ?? 0, `item ${i + 1}: acréscimo`);
  });
  exigirCentavos(totais.discountCentavos, "desconto da venda");
  exigirCentavos(totais.surchargeCentavos, "acréscimo da venda");
  exigirCentavos(totais.freightCentavos, "frete da venda");

  const vProdItens = itens.map((it) => it.totalCentavos);
  const somaDescItens = itens.reduce((a, it) => a + it.discountCentavos, 0);
  // Desconto já rateado pela venda; se não veio por item, rateia o total da venda aqui.
  const vDescItens =
    somaDescItens === 0 && totais.discountCentavos > 0
      ? ratear(totais.discountCentavos, vProdItens)
      : itens.map((it) => it.discountCentavos);
  const somaAcrescItens = itens.reduce((a, it) => a + (it.surchargeCentavos ?? 0), 0);
  const vOutroItens =
    somaAcrescItens === 0 && totais.surchargeCentavos > 0
      ? ratear(totais.surchargeCentavos, vProdItens)
      : itens.map((it) => it.surchargeCentavos ?? 0);
  const vFreteItens = ratear(totais.freightCentavos, vProdItens);

  const itensTotalizados = itens.map((_, i): ItemTotalizado => {
    const vProd = vProdItens[i];
    const vDesc = vDescItens[i];
    if (vDesc > vProd) throw new Error(`Desconto maior que o valor do item ${i + 1}.`);
    const vOutro = vOutroItens[i];
    const vFrete = vFreteItens[i];
    const vLiquido = vProd - vDesc + vOutro + vFrete;
    const vBC = vLiquido;
    return { vProd, vDesc, vOutro, vFrete, vBC, pICMSBp: aliquotaBp, vICMS: calcularIcms(vBC, aliquotaBp), vLiquido };
  });

  const somar = (campo: keyof ItemTotalizado) => itensTotalizados.reduce((a, it) => a + it[campo], 0);
  const vProd = somar("vProd");
  const vDesc = somar("vDesc");
  const vOutro = somar("vOutro");
  const vFrete = somar("vFrete");
  return {
    itens: itensTotalizados,
    vProd,
    vDesc,
    vOutro,
    vFrete,
    vBC: somar("vBC"),
    vICMS: somar("vICMS"),
    vNF: vProd - vDesc + vOutro + vFrete,
  };
}

export type ConferenciaDePagamento =
  | { ok: true; vTroco: number }
  | { ok: false; motivo: "total-divergente" | "pagamento-insuficiente"; mensagem: string };

/**
 * Confere a nota contra a venda: vNF tem de ser o total líquido da venda e os pagamentos menos o
 * troco têm de cobrir o vNF (regra da SEFAZ para o grupo `pag`).
 */
export function conferirPagamentos(vNF: number, pagamentosCentavos: number[], totais: TotaisDaVenda): ConferenciaDePagamento {
  if (vNF !== totais.netCentavos) {
    return {
      ok: false,
      motivo: "total-divergente",
      mensagem: `Total da NFC-e (${formatarReais(vNF)}) diferente do total da venda (${formatarReais(totais.netCentavos)}).`,
    };
  }
  const vPag = pagamentosCentavos.reduce((a, b) => a + b, 0);
  const vTroco = totais.changeCentavos;
  if (pagamentosCentavos.length === 0 || vPag - vTroco < vNF) {
    return {
      ok: false,
      motivo: "pagamento-insuficiente",
      mensagem: `Pagamentos (${formatarReais(vPag - vTroco)}) não cobrem o total da venda (${formatarReais(vNF)}).`,
    };
  }
  return { ok: true, vTroco };
}

/** Centavos → "1234,56" (vírgula decimal, sem milhar) — formato do `icms_total_nota`. */
export function formatarDecimalVirgula(centavos: number): string {
  if (!Number.isInteger(centavos)) throw new Error(`Centavos devem ser inteiros: ${centavos}`);
  const sinal = centavos < 0 ? "-" : "";
  const abs = Math.abs(centavos);
  return `${sinal}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
}

/** Centavos → "1234.56" (ponto decimal) — formato dos valores no XML. */
export function formatarDecimalXml(centavos: number): string {
  return formatarDecimalVirgula(centavos).replace(",", ".");
}

/** Centavos → "R$ 1.234,56". */
export function formatarReais(centavos: number): string {
  const sinal = centavos < 0 ? "-" : "";
  const abs = Math.abs(centavos);
  const inteiro = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sinal}R$ ${inteiro},${String(abs % 100).padStart(2, "0")}`;
}

/** Reais (numeric do banco já convertido) → centavos inteiros. */
export function paraCentavos(reais: number): number {
  return Math.round(reais * 100);
}
