import { describe, expect, it } from "vitest";
import {
  ajusteEfetivo,
  calcularPagamentos,
  calcularVenda,
  descontoAcimaDoTeto,
  montarAjuste,
  percentualDe,
  percentualDeDesconto,
  ratear,
  totalDoItem,
  validarNovoPagamento,
  type ItemParaCalculo,
} from "./calculo-venda";
import { arredondarPercentual, arredondarQuantidade, formatarReais, paraCentavos, paraReais } from "./dinheiro";

const item = (q: number, preco: number, extra: Partial<ItemParaCalculo> = {}): ItemParaCalculo => ({
  quantidade: q,
  precoUnitarioCentavos: preco,
  custoUnitarioCentavos: 0,
  estornado: false,
  servico: false,
  ...extra,
});

describe("dinheiro", () => {
  it("converte reais em centavos sem erro de float", () => {
    expect(paraCentavos(1.005)).toBe(101);
    expect(paraCentavos("18.90")).toBe(1890);
    expect(paraCentavos(0.1 + 0.2)).toBe(30);
    expect(paraCentavos(null)).toBe(0);
    expect(paraCentavos("abc")).toBe(0);
    expect(paraReais(1890)).toBe(18.9);
  });
  it("arredonda quantidade e percentual", () => {
    expect(arredondarQuantidade(1.23456)).toBe(1.235);
    expect(arredondarPercentual(3.123456)).toBe(3.1235);
  });
  it("formata reais", () => {
    expect(formatarReais(123456)).toBe("R$ 1.234,56");
    expect(formatarReais(5)).toBe("R$ 0,05");
    expect(formatarReais(-1000)).toBe("-R$ 10,00");
  });
});

describe("totalDoItem e percentual", () => {
  it("multiplica quantidade fracionada", () => {
    expect(totalDoItem(2, 1890)).toBe(3780);
    expect(totalDoItem(0.355, 4990)).toBe(1771); // 17,7145 → 17,71
    expect(totalDoItem(0.5, 1)).toBe(1); // meio centavo sobe
  });
  it("calcula percentual com 4 casas", () => {
    expect(percentualDe(10000, 10)).toBe(1000);
    expect(percentualDe(3333, 33.3333)).toBe(1111);
    expect(percentualDe(1000, -5)).toBe(50);
  });
});

describe("ratear", () => {
  it("fecha a soma exata pelo maior resto", () => {
    const partes = ratear(100, [1, 1, 1]);
    expect(partes.reduce((s, p) => s + p, 0)).toBe(100);
    expect(partes).toEqual([34, 33, 33]);
  });
  it("é proporcional ao peso e ignora peso zero", () => {
    expect(ratear(300, [1000, 0, 2000])).toEqual([100, 0, 200]);
  });
  it("devolve zeros sem valor ou sem peso", () => {
    expect(ratear(0, [1, 2])).toEqual([0, 0]);
    expect(ratear(10, [0, 0])).toEqual([0, 0]);
  });
});

describe("calcularVenda", () => {
  it("soma itens, custo, quantidades e ignora estornados", () => {
    const v = calcularVenda([
      item(2, 1890, { custoUnitarioCentavos: 750 }),
      item(1, 500),
      item(3, 1000, { estornado: true }),
    ]);
    expect(v.totalBrutoCentavos).toBe(4280);
    expect(v.totalLiquidoCentavos).toBe(4280);
    expect(v.totalCustoCentavos).toBe(1500);
    expect(v.qtdItens).toBe(2);
    expect(v.qtdMercadorias).toBe(3);
    expect(v.itens[2]).toMatchObject({ totalBrutoCentavos: 3000, descontoCentavos: 0, totalLiquidoCentavos: 3000 });
  });

  it("rateia desconto em R$ e fecha o total", () => {
    const v = calcularVenda([item(1, 1000), item(1, 2000)], { tipo: "amount", percentualComSinal: 0, valorComSinalCentavos: -100 });
    expect(v.itens.map((i) => i.descontoCentavos)).toEqual([33, 67]);
    expect(v.totalLiquidoCentavos).toBe(2900);
    expect(v.ajusteCentavos).toBe(-100);
    expect(v.produtos.valorComSinalCentavos).toBe(-100);
    expect(v.produtos.percentualComSinal).toBe(-3.33);
  });

  it("aplica desconto percentual e preço líquido unitário", () => {
    const v = calcularVenda([item(2, 1000)], { tipo: "percent", percentualComSinal: -10, valorComSinalCentavos: 0 });
    expect(v.itens[0]).toMatchObject({ descontoCentavos: 200, totalLiquidoCentavos: 1800, precoLiquidoCentavos: 900 });
    expect(v.produtos).toEqual({ percentualComSinal: -10, valorComSinalCentavos: -200 });
    expect(v.servicos).toEqual({ percentualComSinal: 0, valorComSinalCentavos: 0 });
  });

  it("aplica acréscimo e separa serviços", () => {
    const v = calcularVenda(
      [item(1, 1000), item(1, 1000, { servico: true })],
      { tipo: "percent", percentualComSinal: 10, valorComSinalCentavos: 0 },
    );
    expect(v.itens.map((i) => i.acrescimoCentavos)).toEqual([100, 100]);
    expect(v.totalLiquidoCentavos).toBe(2200);
    expect(v.servicos).toEqual({ percentualComSinal: 10, valorComSinalCentavos: 100 });
  });

  it("limita o desconto em R$ ao total quando itens saem depois", () => {
    const v = calcularVenda([item(1, 500)], { tipo: "amount", percentualComSinal: 0, valorComSinalCentavos: -800 });
    expect(v.totalLiquidoCentavos).toBe(0);
    expect(v.ajusteCentavos).toBe(-500);
  });

  it("soma o frete no total a pagar", () => {
    const v = calcularVenda([item(1, 1000)], undefined, 700);
    expect(v.totalLiquidoCentavos).toBe(1700);
    expect(v.totalLiquidoItensCentavos).toBe(1000);
    expect(v.freteCentavos).toBe(700);
  });

  it("venda vazia zera tudo", () => {
    const v = calcularVenda([], { tipo: "percent", percentualComSinal: -10, valorComSinalCentavos: 0 });
    expect(v.totalLiquidoCentavos).toBe(0);
    expect(v.ajusteCentavos).toBe(0);
    expect(ajusteEfetivo(0, { tipo: "amount", percentualComSinal: 0, valorComSinalCentavos: 10 })).toBe(0);
  });
});

describe("montarAjuste", () => {
  it("monta desconto e acréscimo com sinal", () => {
    expect(montarAjuste(1000, { operacao: "DESCONTO", tipo: "%", percentual: 10, valorCentavos: 0 })).toEqual({
      tipo: "percent",
      percentualComSinal: -10,
      valorComSinalCentavos: 0,
    });
    expect(montarAjuste(1000, { operacao: "ACRESCIMO", tipo: "R$", percentual: 0, valorCentavos: 250 })).toEqual({
      tipo: "amount",
      percentualComSinal: 0,
      valorComSinalCentavos: 250,
    });
  });
  it("remover desconto = R$ 0, mesmo sem itens", () => {
    expect(montarAjuste(0, { operacao: "DESCONTO", tipo: "R$", percentual: 0, valorCentavos: 0 })).toEqual({
      tipo: "amount",
      percentualComSinal: 0,
      valorComSinalCentavos: 0,
    });
  });
  it("recusa desconto inválido", () => {
    expect(montarAjuste(0, { operacao: "DESCONTO", tipo: "R$", percentual: 0, valorCentavos: 10 })).toHaveProperty("erro");
    expect(montarAjuste(1000, { operacao: "DESCONTO", tipo: "%", percentual: 101, valorCentavos: 0 })).toHaveProperty("erro");
    expect(montarAjuste(1000, { operacao: "ACRESCIMO", tipo: "%", percentual: 1001, valorCentavos: 0 })).toHaveProperty("erro");
    expect(montarAjuste(1000, { operacao: "DESCONTO", tipo: "R$", percentual: 0, valorCentavos: 1001 })).toHaveProperty("erro");
  });
  it("percentual de desconto efetivo para o teto", () => {
    expect(percentualDeDesconto(1000, { tipo: "amount", percentualComSinal: 0, valorComSinalCentavos: -100 })).toBe(10);
    expect(percentualDeDesconto(1000, { tipo: "percent", percentualComSinal: -7, valorComSinalCentavos: 0 })).toBe(7);
    expect(percentualDeDesconto(1000, { tipo: "percent", percentualComSinal: 7, valorComSinalCentavos: 0 })).toBe(0);
  });
});

describe("descontoAcimaDoTeto", () => {
  const reais = (c: number) => ({ tipo: "amount" as const, percentualComSinal: 0, valorComSinalCentavos: -c });
  it("R$ fixo dentro do teto vira percentual acima dele quando o bruto cai", () => {
    expect(descontoAcimaDoTeto(10000, reais(500), 5)).toBe(false); // 5% de R$ 100
    expect(descontoAcimaDoTeto(1000, reais(500), 5)).toBe(true); // mesmo R$ 5 sobre R$ 10 = 50%
  });
  it("teto nulo (sem limite), acréscimo e venda sem itens nunca passam do teto", () => {
    expect(descontoAcimaDoTeto(1000, reais(900), null)).toBe(false);
    expect(descontoAcimaDoTeto(1000, { tipo: "amount", percentualComSinal: 0, valorComSinalCentavos: 900 }, 5)).toBe(false);
    expect(descontoAcimaDoTeto(0, reais(500), 5)).toBe(false);
  });
  it("percentual é comparado como foi aplicado", () => {
    expect(descontoAcimaDoTeto(1000, { tipo: "percent", percentualComSinal: -5, valorComSinalCentavos: 0 }, 5)).toBe(false);
    expect(descontoAcimaDoTeto(1000, { tipo: "percent", percentualComSinal: -5.01, valorComSinalCentavos: 0 }, 5)).toBe(true);
  });
});

describe("calcularPagamentos", () => {
  it("dinheiro acima do restante vira troco", () => {
    const s = calcularPagamentos(4500, [
      { valorCentavos: 2000, permiteTroco: false },
      { valorCentavos: 5000, permiteTroco: true },
    ]);
    expect(s.trocos).toEqual([0, 2500]);
    expect(s).toMatchObject({ totalPagoCentavos: 7000, trocoCentavos: 2500, saldoCentavos: 0, quitada: true, trocoInvalido: [] });
  });
  it("pagamento parcial deixa saldo", () => {
    const s = calcularPagamentos(4500, [{ valorCentavos: 1000, permiteTroco: true }]);
    expect(s).toMatchObject({ saldoCentavos: 3500, quitada: false, trocoCentavos: 0 });
  });
  it("marca lançamento que viraria troco inteiro", () => {
    const s = calcularPagamentos(1000, [
      { valorCentavos: 1000, permiteTroco: false },
      { valorCentavos: 500, permiteTroco: true },
    ]);
    expect(s.trocoInvalido).toEqual([1]);
  });
  it("valida novo lançamento", () => {
    expect(validarNovoPagamento(1000, 0, true)).toMatch(/maior que zero/);
    expect(validarNovoPagamento(0, 100, true)).toMatch(/totalmente paga/);
    expect(validarNovoPagamento(1000, 1500, false)).toMatch(/não permite troco/);
    expect(validarNovoPagamento(1000, 1500, true)).toBeNull();
    expect(validarNovoPagamento(1000, 1000, false)).toBeNull();
  });
});
