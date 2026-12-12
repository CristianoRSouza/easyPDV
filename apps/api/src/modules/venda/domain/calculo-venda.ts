/**
 * Contas da venda em CENTAVOS: itens, desconto/acréscimo geral (% ou R$) rateado entre os itens,
 * frete, troco e saldo. Funções puras — o serviço carrega os dados, chama e grava o resultado na
 * mesma transação da operação.
 */
import { formatarReais } from "./dinheiro";

export interface ItemParaCalculo {
  quantidade: number; // até 3 casas
  precoUnitarioCentavos: number;
  custoUnitarioCentavos: number;
  estornado: boolean;
  servico: boolean;
}

/** Ajuste geral gravado na venda: valores COM SINAL (negativo = desconto, positivo = acréscimo). */
export interface AjusteGeral {
  tipo: "percent" | "amount";
  percentualComSinal: number; // usado quando tipo = percent (até 4 casas)
  valorComSinalCentavos: number; // usado quando tipo = amount
}

export interface ItemCalculado {
  totalBrutoCentavos: number;
  descontoCentavos: number;
  acrescimoCentavos: number;
  totalLiquidoCentavos: number;
  precoLiquidoCentavos: number;
}

export interface AjusteDoGrupo {
  percentualComSinal: number;
  valorComSinalCentavos: number;
}

export interface VendaCalculada {
  itens: ItemCalculado[];
  totalBrutoCentavos: number;
  totalLiquidoItensCentavos: number;
  /** Total a pagar: itens líquidos + frete. */
  totalLiquidoCentavos: number;
  totalCustoCentavos: number;
  freteCentavos: number;
  qtdItens: number;
  qtdMercadorias: number;
  /** Ajuste efetivo (com sinal) depois de limitar ao total. */
  ajusteCentavos: number;
  produtos: AjusteDoGrupo;
  servicos: AjusteDoGrupo;
}

const SEM_AJUSTE: AjusteGeral = { tipo: "amount", percentualComSinal: 0, valorComSinalCentavos: 0 };

/** Total bruto do item: quantidade (3 casas) × preço, arredondado meio para cima. */
export function totalDoItem(quantidade: number, precoCentavos: number): number {
  const milesimos = Math.round(quantidade * 1000);
  return Math.round((milesimos * precoCentavos) / 1000);
}

/** Valor (centavos) de um percentual sobre uma base, com 4 casas no percentual. */
export function percentualDe(baseCentavos: number, percentual: number): number {
  const p = Math.round(Math.abs(percentual) * 10000);
  return Math.round((baseCentavos * p) / 1_000_000);
}

/**
 * Rateia `valor` (centavos, ≥ 0) proporcionalmente aos pesos pelo método do maior resto: a soma
 * das partes é exatamente `valor`. Pesos zero recebem zero.
 */
export function ratear(valor: number, pesos: number[]): number[] {
  const total = pesos.reduce((s, p) => s + p, 0);
  if (valor <= 0 || total <= 0) return pesos.map(() => 0);
  const partes = pesos.map((p) => Math.floor((valor * p) / total));
  const restos = pesos.map((p, i) => ({ i, resto: (valor * p) % total }));
  let falta = valor - partes.reduce((s, p) => s + p, 0);
  restos.sort((a, b) => b.resto - a.resto || a.i - b.i);
  for (const r of restos) {
    if (falta <= 0) break;
    if (pesos[r.i] <= 0) continue;
    partes[r.i] += 1;
    falta -= 1;
  }
  return partes;
}

/** Ajuste efetivo (com sinal), limitado: desconto nunca passa do total bruto. */
export function ajusteEfetivo(totalBrutoCentavos: number, ajuste: AjusteGeral): number {
  if (totalBrutoCentavos <= 0) return 0;
  const bruto =
    ajuste.tipo === "percent"
      ? Math.sign(ajuste.percentualComSinal) * percentualDe(totalBrutoCentavos, ajuste.percentualComSinal)
      : ajuste.valorComSinalCentavos;
  return bruto < 0 ? -Math.min(-bruto, totalBrutoCentavos) : bruto;
}

function percentualEfetivo(ajusteCentavos: number, baseCentavos: number): number {
  if (baseCentavos <= 0 || ajusteCentavos === 0) return 0;
  return Math.round((ajusteCentavos / baseCentavos) * 10000) / 100;
}

/** Recalcula a venda inteira. Itens estornados ficam fora dos totais e do rateio. */
export function calcularVenda(itens: ItemParaCalculo[], ajuste: AjusteGeral = SEM_AJUSTE, freteCentavos = 0): VendaCalculada {
  const brutos = itens.map((i) => (i.estornado ? 0 : totalDoItem(i.quantidade, i.precoUnitarioCentavos)));
  const totalBruto = brutos.reduce((s, b) => s + b, 0);
  const ajusteTotal = ajusteEfetivo(totalBruto, ajuste);
  const partes = ratear(Math.abs(ajusteTotal), brutos);

  let totalLiquidoItens = 0;
  let totalCusto = 0;
  let qtdItens = 0;
  let qtdMilesimos = 0;
  const grupos = { produtos: { base: 0, ajuste: 0 }, servicos: { base: 0, ajuste: 0 } };

  const calculados: ItemCalculado[] = itens.map((item, i) => {
    const totalBruto = item.estornado ? totalDoItem(item.quantidade, item.precoUnitarioCentavos) : brutos[i];
    if (item.estornado) {
      return {
        totalBrutoCentavos: totalBruto,
        descontoCentavos: 0,
        acrescimoCentavos: 0,
        totalLiquidoCentavos: totalBruto,
        precoLiquidoCentavos: item.precoUnitarioCentavos,
      };
    }
    const desconto = ajusteTotal < 0 ? partes[i] : 0;
    const acrescimo = ajusteTotal > 0 ? partes[i] : 0;
    const liquido = totalBruto - desconto + acrescimo;
    totalLiquidoItens += liquido;
    totalCusto += totalDoItem(item.quantidade, item.custoUnitarioCentavos);
    qtdItens += 1;
    qtdMilesimos += Math.round(item.quantidade * 1000);
    const g = item.servico ? grupos.servicos : grupos.produtos;
    g.base += totalBruto;
    g.ajuste += acrescimo - desconto;
    return {
      totalBrutoCentavos: totalBruto,
      descontoCentavos: desconto,
      acrescimoCentavos: acrescimo,
      totalLiquidoCentavos: liquido,
      precoLiquidoCentavos: item.quantidade > 0 ? Math.round(liquido / item.quantidade) : 0,
    };
  });

  const doGrupo = (g: { base: number; ajuste: number }): AjusteDoGrupo => ({
    percentualComSinal:
      g.base <= 0 || g.ajuste === 0
        ? 0
        : ajuste.tipo === "percent"
          ? ajuste.percentualComSinal
          : percentualEfetivo(g.ajuste, g.base),
    valorComSinalCentavos: g.ajuste,
  });

  return {
    itens: calculados,
    totalBrutoCentavos: totalBruto,
    totalLiquidoItensCentavos: totalLiquidoItens,
    totalLiquidoCentavos: totalLiquidoItens + freteCentavos,
    totalCustoCentavos: totalCusto,
    freteCentavos,
    qtdItens,
    qtdMercadorias: qtdMilesimos / 1000,
    ajusteCentavos: ajusteTotal,
    produtos: doGrupo(grupos.produtos),
    servicos: doGrupo(grupos.servicos),
  };
}

// ---------------------------------------------------------------------------
// Desconto/acréscimo geral (PUT /venda/desconto)
// ---------------------------------------------------------------------------

export interface PedidoDeAjuste {
  operacao: "DESCONTO" | "ACRESCIMO";
  tipo: "%" | "R$";
  percentual: number; // sempre ≥ 0
  valorCentavos: number; // sempre ≥ 0
}

/**
 * Valida o pedido e devolve o ajuste a gravar (com sinal) ou a mensagem de erro (400).
 * "Remover desconto" = DESCONTO, R$, 0.
 */
export function montarAjuste(totalBrutoCentavos: number, p: PedidoDeAjuste): AjusteGeral | { erro: string } {
  const sinal = p.operacao === "DESCONTO" ? -1 : 1;
  const valor = p.tipo === "%" ? p.percentual : p.valorCentavos;
  if (valor === 0) return { ...SEM_AJUSTE, tipo: p.tipo === "%" ? "percent" : "amount" };
  if (totalBrutoCentavos <= 0) return { erro: "Venda sem itens para aplicar desconto ou acréscimo." };
  if (p.tipo === "%") {
    if (p.operacao === "DESCONTO" && p.percentual > 100) return { erro: "Desconto não pode ser maior que 100%." };
    if (p.percentual > 1000) return { erro: "Acréscimo não pode ser maior que 1000%." };
    return { tipo: "percent", percentualComSinal: sinal * Math.round(p.percentual * 10000) / 10000, valorComSinalCentavos: 0 };
  }
  if (p.operacao === "DESCONTO" && p.valorCentavos > totalBrutoCentavos) {
    return { erro: `Desconto (${formatarReais(p.valorCentavos)}) maior que o total dos itens (${formatarReais(totalBrutoCentavos)}).` };
  }
  return { tipo: "amount", percentualComSinal: 0, valorComSinalCentavos: sinal * p.valorCentavos };
}

/** Percentual de desconto efetivo (positivo) para comparar com o teto do nível de acesso. */
export function percentualDeDesconto(totalBrutoCentavos: number, ajuste: AjusteGeral): number {
  const efetivo = ajusteEfetivo(totalBrutoCentavos, ajuste);
  if (efetivo >= 0 || totalBrutoCentavos <= 0) return 0;
  if (ajuste.tipo === "percent") return Math.abs(ajuste.percentualComSinal);
  return (-efetivo / totalBrutoCentavos) * 100;
}

/** O desconto efetivo sobre o bruto atual passa do teto (%) do nível? Teto `null` = sem limite. */
export function descontoAcimaDoTeto(totalBrutoCentavos: number, ajuste: AjusteGeral, teto: number | null): boolean {
  return teto !== null && percentualDeDesconto(totalBrutoCentavos, ajuste) > teto + 1e-9;
}

// ---------------------------------------------------------------------------
// Pagamentos: troco e saldo
// ---------------------------------------------------------------------------

export interface PagamentoParaCalculo {
  valorCentavos: number;
  permiteTroco: boolean;
}

export interface SituacaoDosPagamentos {
  trocos: number[]; // troco de cada lançamento, na ordem recebida
  totalPagoCentavos: number; // soma dos valores lançados
  trocoCentavos: number;
  /** Quanto falta pagar (negativo = pago a mais sem troco). */
  saldoCentavos: number;
  quitada: boolean;
  /** Índices em que o lançamento inteiro viraria troco (violaria `change_amount < amount`). */
  trocoInvalido: number[];
}

/**
 * Distribui o troco: percorre os lançamentos na ordem (n_itemformapagto); só formas que permitem
 * troco (dinheiro, cupom especial) devolvem o que passar do restante.
 */
export function calcularPagamentos(totalLiquidoCentavos: number, pagamentos: PagamentoParaCalculo[]): SituacaoDosPagamentos {
  let restante = totalLiquidoCentavos;
  let totalPago = 0;
  let trocoTotal = 0;
  const trocoInvalido: number[] = [];
  const trocos = pagamentos.map((p, i) => {
    const aplicado = Math.min(p.valorCentavos, Math.max(restante, 0));
    const troco = p.permiteTroco ? p.valorCentavos - aplicado : 0;
    if (troco > 0 && troco >= p.valorCentavos) trocoInvalido.push(i);
    restante -= p.valorCentavos - troco;
    totalPago += p.valorCentavos;
    trocoTotal += troco;
    return troco;
  });
  return {
    trocos,
    totalPagoCentavos: totalPago,
    trocoCentavos: trocoTotal,
    saldoCentavos: restante,
    quitada: restante <= 0,
    trocoInvalido,
  };
}

/** Confere se um novo lançamento cabe na venda. Devolve a mensagem de erro ou null. */
export function validarNovoPagamento(saldoCentavos: number, valorCentavos: number, permiteTroco: boolean): string | null {
  if (valorCentavos <= 0) return "Valor deve ser maior que zero.";
  if (saldoCentavos <= 0) return "A venda já está totalmente paga.";
  if (!permiteTroco && valorCentavos > saldoCentavos) {
    return `Valor maior que o restante a pagar (${formatarReais(saldoCentavos)}). Esta forma de pagamento não permite troco.`;
  }
  return null;
}
