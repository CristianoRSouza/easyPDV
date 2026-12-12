import { describe, expect, it } from "vitest";
import { avaliarCredito, CODIGO_CREDITO, type DadosDeCredito } from "./credito";
import { comHora, dataLocal, diasEntre, hojeEm, somarDias, somarMeses } from "./datas";
import { descricaoDcp, eCartao, eCheque, normalizarCodigoForma, parcelaNascePaga, rotuloDelivery, tPagDoCartao } from "./formas";
import { dividirEmParcelas, gerarParcelas, redistribuir, strParcela } from "./parcelas";

describe("datas", () => {
  it("interpreta os formatos do legado", () => {
    expect(dataLocal("2025-01-31")).toBe("2025-01-31");
    expect(dataLocal("2025-01-31T00:00:00")).toBe("2025-01-31");
    // edit manda ISO com fuso: 12:00 local = 15:00Z → mesma data em São Paulo
    expect(dataLocal("2025-03-10T15:00:00.000Z")).toBe("2025-03-10");
    // 01:00Z ainda é o dia anterior em São Paulo
    expect(dataLocal("2025-03-10T01:00:00Z")).toBe("2025-03-09");
    expect(dataLocal("")).toBeNull();
    expect(dataLocal(undefined)).toBeNull();
    expect(dataLocal("2025-13-99Zx")).toBeNull();
  });
  it("soma dias, meses e conta dias", () => {
    expect(somarDias("2025-01-31", 1)).toBe("2025-02-01");
    expect(somarMeses("2025-01-31", 1)).toBe("2025-02-28");
    expect(somarMeses("2024-01-31", 1)).toBe("2024-02-29");
    expect(somarMeses("2025-11-15", 2)).toBe("2026-01-15");
    expect(diasEntre("2025-01-01", "2025-03-01")).toBe(59);
    expect(comHora("2025-01-01")).toBe("2025-01-01T00:00:00");
    expect(hojeEm(new Date("2025-06-01T02:00:00Z"))).toBe("2025-05-31");
  });
});

describe("parcelas", () => {
  const base = {
    valorCentavos: 10000,
    parcelas: 3,
    ativarEntrada: false,
    prazoDiasEntrada: 0,
    dataEntrada: null,
    prazoDias: 30,
    dataVencimento: null,
    manterMesmoDiaMes: false,
    hoje: "2025-01-31",
  };

  it("divide os centavos sem perder nada", () => {
    expect(dividirEmParcelas(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(redistribuir(100, 0)).toEqual([100]);
    expect(strParcela(1, 3)).toBe("01/03");
  });

  it("3 parcelas a cada 30 dias", () => {
    const p = gerarParcelas(base);
    expect(p.map((x) => [x.numero, x.valorCentavos, x.vencimento, x.prazoDias])).toEqual([
      [1, 3334, "2025-03-02", 30],
      [2, 3333, "2025-04-01", 60],
      [3, 3333, "2025-05-01", 90],
    ]);
  });

  it("mantém o mesmo dia do mês só com prazo 30", () => {
    const p = gerarParcelas({ ...base, dataVencimento: "2025-02-28", manterMesmoDiaMes: true });
    expect(p.map((x) => x.vencimento)).toEqual(["2025-02-28", "2025-03-28", "2025-04-28"]);
    // o legado manda a flag sempre true: com prazo 15 ela é ignorada
    const q = gerarParcelas({ ...base, prazoDias: 15, manterMesmoDiaMes: true });
    expect(q.map((x) => x.vencimento)).toEqual(["2025-02-15", "2025-03-02", "2025-03-17"]);
  });

  it("com entrada: 1 + N parcelas iguais; entrada na data informada", () => {
    const p = gerarParcelas({ ...base, parcelas: 2, ativarEntrada: true, dataEntrada: "2025-02-05", dataVencimento: "2025-03-01" });
    expect(p.map((x) => [x.entrada, x.valorCentavos, x.vencimento])).toEqual([
      [true, 3334, "2025-02-05"],
      [false, 3333, "2025-03-01"],
      [false, 3333, "2025-03-31"],
    ]);
    const q = gerarParcelas({ ...base, parcelas: 1, ativarEntrada: true, prazoDiasEntrada: 5 });
    expect(q[0]).toMatchObject({ entrada: true, vencimento: "2025-02-05", prazoDias: 5 });
  });

  it("à vista: 1 parcela hoje; prazo 0 usa intervalo de 30 nas demais", () => {
    expect(gerarParcelas({ ...base, parcelas: 1, prazoDias: 0 })).toEqual([
      { numero: 1, entrada: false, valorCentavos: 10000, vencimento: "2025-01-31", prazoDias: 0 },
    ]);
    expect(gerarParcelas({ ...base, parcelas: 2, prazoDias: 0 }).map((x) => x.vencimento)).toEqual(["2025-01-31", "2025-03-02"]);
  });
});

describe("crédito", () => {
  const d: DadosDeCredito = {
    formaExigeCliente: true,
    consumidorFinal: false,
    clienteAtivo: true,
    situacao: "released",
    limiteCentavos: 50000,
    emUsoCentavos: 10000,
    valorCentavos: 20000,
    liberacaoInformada: false,
  };
  it("autoriza dentro do limite e formas à vista", () => {
    expect(avaliarCredito(d)).toMatchObject({ autorizado: true, precisa_confirmacao: false, codigo_credito: 0 });
    expect(avaliarCredito({ ...d, formaExigeCliente: false, consumidorFinal: true })).toMatchObject({ autorizado: true });
  });
  it("acima do limite pede liberação, com detalhes", () => {
    const r = avaliarCredito({ ...d, valorCentavos: 45000 });
    expect(r).toMatchObject({ autorizado: false, precisa_confirmacao: true, codigo_credito: CODIGO_CREDITO.LIMITE });
    expect(r.mensagens_detalhe).toContain("Disponível: R$ 400,00");
    expect(r.mensagem).toContain("\n");
  });
  it("bloqueado e negativado pedem liberação; inativo e consumidor recusam", () => {
    expect(avaliarCredito({ ...d, situacao: "blocked" })).toMatchObject({ precisa_confirmacao: true, codigo_credito: 2 });
    expect(avaliarCredito({ ...d, situacao: "negative" })).toMatchObject({ precisa_confirmacao: true, codigo_credito: 3 });
    expect(avaliarCredito({ ...d, situacao: "inactive" })).toMatchObject({ autorizado: false, precisa_confirmacao: false, codigo_credito: 4 });
    expect(avaliarCredito({ ...d, clienteAtivo: false })).toMatchObject({ codigo_credito: 4 });
    expect(avaliarCredito({ ...d, consumidorFinal: true })).toMatchObject({ autorizado: false, precisa_confirmacao: false, codigo_credito: 5 });
  });
  it("liberação informada autoriza", () => {
    expect(avaliarCredito({ ...d, situacao: "blocked", liberacaoInformada: true })).toMatchObject({ autorizado: true, codigo_credito: 6 });
  });
});

describe("formas", () => {
  it("normaliza 601/602 e classifica", () => {
    expect(normalizarCodigoForma(601)).toBe(-1);
    expect(normalizarCodigoForma(602)).toBe(-2);
    expect(normalizarCodigoForma(1)).toBe(1);
    expect(parcelaNascePaga("cash")).toBe(true);
    expect(parcelaNascePaga("store_credit")).toBe(false);
    expect(eCartao("card")).toBe(true);
    expect(eCartao("pix")).toBe(false);
    expect(eCheque("third_party_check")).toBe(true);
  });
  it("textos de DCP, tPag e delivery", () => {
    expect([1, 2, 3, 4, null].map(descricaoDcp)).toEqual(["DÉBITO", "CRÉDITO À VISTA", "CRÉDITO PARCELADO LOJA", "CRÉDITO PARCELADO ADM", ""]);
    expect(tPagDoCartao(1)).toBe("04");
    expect(tPagDoCartao(3)).toBe("03");
    expect(rotuloDelivery("Dinheiro")).toBe("DINHEIRO");
    expect(rotuloDelivery("CRÉDITO")).toBe("CARTÃO DE CRÉDITO");
    expect(rotuloDelivery("débito")).toBe("CARTÃO DE DÉBITO");
    expect(rotuloDelivery("PIX")).toBe("PIX");
  });
});
