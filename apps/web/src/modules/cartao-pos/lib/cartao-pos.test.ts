import type { PlanoCartao } from "@easypdv/shared";
import { ajustarOpcao, codigoDcpDaOpcao, ehParcelado, filtrarPorTexto, opcoesDoPlano, parcelasDoPlano } from "./opcoes";
import { montarConfirmacao, passoAnterior, primeiroErro, proximoPasso, validarPasso, type EstadoPOS } from "./wizard";

const linha = (dcp: string, parcela: string): PlanoCartao => ({
  n_codigodcp: dcp,
  str_descricaodcp: "",
  n_parcela: parcela,
  n_tarifa: "0",
  n_tipo_calculo_d_pgto: "0",
  n_dias_pagto: "30",
  n_codigocontabanco: "1",
});

const ESTADO: EstadoPOS = {
  valorCentavos: 10000,
  restanteCentavos: 10000,
  permitirTroco: "N",
  adquirente: { str_id: "ADQ1", str_adquirente: "STONE", str_padrao: "S" },
  bandeira: { n_codigoopcartao: "12", str_descricao: "VISA" },
  opcao: "CREDITO",
  parcelas: 1,
  cvDocNsu: " 123456 ",
  autorizacao: " AB12 ",
};

describe("opcoes do plano", () => {
  it("habilita só os códigos DCP presentes no plano", () => {
    const op = opcoesDoPlano([linha("2", "1"), linha("3", "2"), linha("3", "3")]);
    expect(op.map((o) => [o.valor, o.habilitada])).toEqual([
      ["DEBITO", false],
      ["CREDITO", true],
      ["PARCELADO_LOJA", true],
      ["PARCELADO_ADM", false],
    ]);
  });

  it("sem plano, tudo desabilitado", () => {
    expect(opcoesDoPlano(undefined).every((o) => !o.habilitada)).toBe(true);
  });

  it("ajusta a opção para a primeira habilitada", () => {
    const op = opcoesDoPlano([linha("1", "1")]);
    expect(ajustarOpcao("CREDITO", op)).toBe("DEBITO");
    expect(ajustarOpcao("DEBITO", op)).toBe("DEBITO");
    expect(ajustarOpcao("CREDITO", opcoesDoPlano([]))).toBe("CREDITO");
  });

  it("parcelas do plano ordenadas e sem repetição; fallback 2..12; à vista vazio", () => {
    const plano = [linha("4", "6"), linha("4", "2"), linha("4", "2"), linha("3", "10")];
    expect(parcelasDoPlano(plano, "PARCELADO_ADM")).toEqual([2, 6]);
    expect(parcelasDoPlano(plano, "PARCELADO_LOJA")).toEqual([10]);
    expect(parcelasDoPlano([linha("2", "1")], "PARCELADO_LOJA")).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(parcelasDoPlano(plano, "CREDITO")).toEqual([]);
  });

  it("códigos DCP e parcelado", () => {
    expect([codigoDcpDaOpcao("DEBITO"), codigoDcpDaOpcao("CREDITO"), codigoDcpDaOpcao("PARCELADO_LOJA"), codigoDcpDaOpcao("PARCELADO_ADM")]).toEqual([1, 2, 3, 4]);
    expect(ehParcelado("PARCELADO_ADM")).toBe(true);
    expect(ehParcelado("DEBITO")).toBe(false);
  });

  it("filtra sem caixa e sem acento", () => {
    const itens = ["Crédito Visa", "MASTER", "Elo"];
    expect(filtrarPorTexto(itens, "credito", (s) => s)).toEqual(["Crédito Visa"]);
    expect(filtrarPorTexto(itens, "  ", (s) => s)).toEqual(itens);
  });
});

describe("wizard", () => {
  it("valida cada passo", () => {
    expect(validarPasso(1, { ...ESTADO, valorCentavos: 0 })).toBe("Informe um valor válido");
    expect(validarPasso(1, { ...ESTADO, valorCentavos: 10001 })).toMatch(/não permite troco/);
    expect(validarPasso(1, { ...ESTADO, valorCentavos: 10001, permitirTroco: "S" })).toBeNull();
    expect(validarPasso(2, { ...ESTADO, adquirente: null })).toBe("Selecione um adquirente");
    expect(validarPasso(3, { ...ESTADO, bandeira: null })).toBe("Selecione uma bandeira");
    expect(validarPasso(5, { ...ESTADO, opcao: "PARCELADO_LOJA", parcelas: 0 })).toBe("Selecione o número de parcelas");
    expect(validarPasso(6, { ...ESTADO, autorizacao: "  " })).toBe("Informe o código de autorização");
    expect(primeiroErro(ESTADO)).toBeNull();
    expect(primeiroErro({ ...ESTADO, bandeira: null })).toEqual({ passo: 3, mensagem: "Selecione uma bandeira" });
  });

  it("à vista pula o passo de parcelas nos dois sentidos", () => {
    expect(proximoPasso(4, "CREDITO")).toBe(6);
    expect(proximoPasso(4, "PARCELADO_LOJA")).toBe(5);
    expect(proximoPasso(1, "CREDITO")).toBe(2);
    expect(passoAnterior(6, "DEBITO")).toBe(4);
    expect(passoAnterior(6, "PARCELADO_ADM")).toBe(5);
    expect(passoAnterior(1, "DEBITO")).toBe(1);
  });

  it("monta o bloco tef com os campos que o legado descartava", () => {
    expect(montarConfirmacao(ESTADO)).toEqual({
      valor: 100,
      parcelas: 1,
      descricao: "Crédito - VISA",
      tef: {
        FoiInformado: true,
        TefPos: "1",
        Autorizacao: "AB12",
        NSU: "123456",
        IDAdquirente: "ADQ1",
        CodigoDCP: 2,
        CodigoOpCartao: 12,
        Adquirente: "STONE",
        Bandeira: "VISA",
        CvDocNsu: "123456",
        OpcaoPagamento: "CREDITO",
      },
    });
  });

  it("parcelado leva as parcelas e o DCP da opção", () => {
    const c = montarConfirmacao({ ...ESTADO, opcao: "PARCELADO_ADM", parcelas: 3, valorCentavos: 30001 });
    expect(c.parcelas).toBe(3);
    expect(c.valor).toBe(300.01);
    expect(c.tef.CodigoDCP).toBe(4);
    expect(c.descricao).toBe("Parcelado Adm - VISA");
  });

  it("exige adquirente e bandeira", () => {
    expect(() => montarConfirmacao({ ...ESTADO, adquirente: null })).toThrow();
  });
});
