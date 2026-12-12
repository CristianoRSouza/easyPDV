import { describe, expect, it } from "vitest";
import {
  calcularIcms,
  conferirPagamentos,
  formatarDecimalVirgula,
  formatarDecimalXml,
  formatarReais,
  paraCentavos,
  ratear,
  totalizarNfce,
} from "./calculos-fiscais";

const semAjuste = { discountCentavos: 0, surchargeCentavos: 0, freightCentavos: 0, netCentavos: 0, paidCentavos: 0, changeCentavos: 0 };

describe("ratear", () => {
  it("é proporcional e não perde centavo", () => {
    expect(ratear(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(ratear(1000, [2990, 1290, 600])).toEqual([613, 264, 123]);
    const r = ratear(7, [3, 3, 3, 1]);
    expect(r.reduce((a, b) => a + b, 0)).toBe(7);
  });

  it("pesos zerados dividem igual; total zero dá zeros", () => {
    expect(ratear(10, [0, 0])).toEqual([5, 5]);
    expect(ratear(0, [5, 5])).toEqual([0, 0]);
    expect(ratear(0, [])).toEqual([]);
    expect(() => ratear(5, [])).toThrow();
    expect(() => ratear(1.5, [1])).toThrow();
  });
});

describe("calcularIcms", () => {
  it("arredonda meio centavo para cima", () => {
    expect(calcularIcms(1000, 1800)).toBe(180);
    expect(calcularIcms(1290, 1800)).toBe(232); // 232,2
    expect(calcularIcms(25, 1800)).toBe(5); // 4,5 → 5
    expect(calcularIcms(0, 1800)).toBe(0);
    expect(() => calcularIcms(100, 10001)).toThrow();
  });
});

describe("totalizarNfce", () => {
  it("sem ajustes: base = valor do item e vNF = soma", () => {
    const t = totalizarNfce(
      [
        { totalCentavos: 2990, discountCentavos: 0 },
        { totalCentavos: 1290, discountCentavos: 0 },
      ],
      { ...semAjuste, netCentavos: 4280 },
    );
    expect(t).toMatchObject({ vProd: 4280, vDesc: 0, vOutro: 0, vFrete: 0, vBC: 4280, vNF: 4280 });
    expect(t.itens.map((i) => i.vICMS)).toEqual([538, 232]); // 538,2 e 232,2
    expect(t.vICMS).toBe(770);
  });

  it("usa o desconto rateado do item quando veio", () => {
    const t = totalizarNfce(
      [
        { totalCentavos: 1000, discountCentavos: 100 },
        { totalCentavos: 500, discountCentavos: 50 },
      ],
      { ...semAjuste, discountCentavos: 150, netCentavos: 1350 },
    );
    expect(t.itens.map((i) => i.vDesc)).toEqual([100, 50]);
    expect(t.vNF).toBe(1350);
    expect(t.vBC).toBe(1350);
  });

  it("rateia desconto, acréscimo e frete da venda quando não vêm por item", () => {
    const t = totalizarNfce(
      [
        { totalCentavos: 3000, discountCentavos: 0 },
        { totalCentavos: 1000, discountCentavos: 0 },
      ],
      { ...semAjuste, discountCentavos: 400, surchargeCentavos: 100, freightCentavos: 500, netCentavos: 4200 },
    );
    expect(t.itens.map((i) => [i.vDesc, i.vOutro, i.vFrete])).toEqual([
      [300, 75, 375],
      [100, 25, 125],
    ]);
    expect(t).toMatchObject({ vProd: 4000, vDesc: 400, vOutro: 100, vFrete: 500, vNF: 4200, vBC: 4200 });
  });

  it("usa o acréscimo rateado do item quando veio", () => {
    const t = totalizarNfce(
      [
        { totalCentavos: 1000, discountCentavos: 0, surchargeCentavos: 30 },
        { totalCentavos: 1000, discountCentavos: 0, surchargeCentavos: 20 },
      ],
      { ...semAjuste, surchargeCentavos: 50, netCentavos: 2050 },
    );
    expect(t.itens.map((i) => i.vOutro)).toEqual([30, 20]);
    expect(t.vNF).toBe(2050);
  });

  it("recusa venda sem itens e desconto maior que o item", () => {
    expect(() => totalizarNfce([], semAjuste)).toThrow(/itens/);
    expect(() => totalizarNfce([{ totalCentavos: 100, discountCentavos: 200 }], semAjuste)).toThrow(/Desconto/);
  });
});

describe("conferirPagamentos", () => {
  const totais = { ...semAjuste, netCentavos: 4280, changeCentavos: 720 };
  it("aceita pagamento com troco que cobre o total", () => {
    expect(conferirPagamentos(4280, [5000], totais)).toEqual({ ok: true, vTroco: 720 });
  });
  it("recusa pagamento insuficiente e total divergente", () => {
    expect(conferirPagamentos(4280, [4000], { ...totais, changeCentavos: 0 })).toMatchObject({ ok: false, motivo: "pagamento-insuficiente" });
    expect(conferirPagamentos(4280, [], totais)).toMatchObject({ ok: false, motivo: "pagamento-insuficiente" });
    expect(conferirPagamentos(4000, [5000], totais)).toMatchObject({ ok: false, motivo: "total-divergente" });
  });
});

describe("formatação", () => {
  it("vírgula decimal do icms_total_nota", () => {
    expect(formatarDecimalVirgula(123)).toBe("1,23");
    expect(formatarDecimalVirgula(0)).toBe("0,00");
    expect(formatarDecimalVirgula(5)).toBe("0,05");
    expect(formatarDecimalVirgula(123456)).toBe("1234,56");
    expect(formatarDecimalVirgula(-150)).toBe("-1,50");
    expect(formatarDecimalVirgula(77)).toMatch(/^-?\d+(,\d+)?$/);
  });
  it("ponto no XML e reais com milhar", () => {
    expect(formatarDecimalXml(123456)).toBe("1234.56");
    expect(formatarReais(123456)).toBe("R$ 1.234,56");
    expect(paraCentavos(12.9)).toBe(1290);
    expect(paraCentavos(0.1 + 0.2)).toBe(30);
  });
});
