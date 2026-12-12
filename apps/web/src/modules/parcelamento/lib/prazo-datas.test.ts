import { dataBaseParcelas, dataHojeParcelamento, dataPorPrazo, podeManterMesmoDia, prazoPorData, previaParcelas } from "./prazo-datas";

describe("prazo-datas", () => {
  it("usa a data do servidor (só a parte da data)", () => {
    expect(dataHojeParcelamento("2026-12-10T23:30:00")).toBe("2026-12-10");
  });

  it("sem data do servidor, usa hoje em Brasília — não UTC (bug do legado depois das 21h)", () => {
    // 10/12 às 22h em Brasília = 11/12 01:00 UTC.
    expect(dataHojeParcelamento(undefined, new Date("2026-12-11T01:00:00Z"))).toBe("2026-12-10");
  });

  it("prazo ↔ data, atravessando mês e ano", () => {
    expect(dataPorPrazo("2026-12-10", 28)).toBe("2027-01-07");
    expect(dataPorPrazo("2026-01-31", 30)).toBe("2026-03-02");
    expect(prazoPorData("2026-12-10", "2027-01-07")).toBe(28);
    expect(prazoPorData("2026-12-10", "2026-12-01")).toBe(0);
    expect(prazoPorData("", "2026-12-01")).toBe(0);
  });

  it("base das parcelas: entrada só se ativa e marcada", () => {
    const b = { dataHoje: "2026-12-10", dataEntrada: "2026-12-20" };
    expect(dataBaseParcelas({ ...b, ativarEntrada: true, prazoAPartirDataEntrada: true })).toBe("2026-12-20");
    expect(dataBaseParcelas({ ...b, ativarEntrada: false, prazoAPartirDataEntrada: true })).toBe("2026-12-10");
    expect(dataBaseParcelas({ ...b, ativarEntrada: true, prazoAPartirDataEntrada: false })).toBe("2026-12-10");
  });

  it("prévia: com entrada divide em 1 + N", () => {
    expect(previaParcelas(30000, 3, false)).toEqual({ valorParcelaCentavos: 10000, valorEntradaCentavos: 0, qtdeDemais: 3, qtdeTotal: 3, totalCentavos: 30000 });
    expect(previaParcelas(40000, 3, true)).toMatchObject({ valorParcelaCentavos: 10000, valorEntradaCentavos: 10000, qtdeTotal: 4 });
    expect(previaParcelas(1000, 0, false).qtdeTotal).toBe(1);
  });

  it("mesmo dia do mês só com prazo 30", () => {
    expect(podeManterMesmoDia(30)).toBe(true);
    expect(podeManterMesmoDia(28)).toBe(false);
  });
});
