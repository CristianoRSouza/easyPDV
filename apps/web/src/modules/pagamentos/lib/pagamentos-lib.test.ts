import type { PagamentoLancado } from "../api/tipos";
import { apagarCentavos, digitarCentavos, MAX_CENTAVOS, paraCentavos, paraReais, previaValor, resumirPagamentos, textoParaCentavos, trocoNaoPermitido } from "./centavos";
import { adicionarDias, dataBRParaISO, dataComFusoParaApi, dataParaApi, diasEntre, formatarDataBR, hojeBrasilia, prazoDoVencimento, somenteData, vencimentoDoPrazo } from "./datas";
import { capitalizarPalavras, classificarFormas, completarFormasEspeciais, exigeClienteCadastrado, formaDoAtalho, formaPadrao, normalizarCodigoForma, rotaDaForma } from "./formas";
import { agruparPagamentos, exigeCancelamentoTEF, mapearPagamento, mapearPagamentos, parcelasDoLancamento, podeEditar, podeExcluir, tipoPelaDescricao, tituloGrupo } from "./mapear-pagamento";

describe("centavos", () => {
  it("converte sem erro de float", () => {
    expect(paraCentavos(0.1 + 0.2)).toBe(30);
    expect(paraCentavos(19.99)).toBe(1999);
    expect(paraCentavos(undefined)).toBe(0);
    expect(paraReais(1999)).toBe(19.99);
  });

  it("resume pagamentos: falta, troco, quitado e progresso", () => {
    expect(resumirPagamentos(10000, [3000, 2000])).toEqual({ totalCentavos: 10000, pagoCentavos: 5000, restanteCentavos: 5000, trocoCentavos: 0, quitado: false, progresso: 50 });
    const comTroco = resumirPagamentos(10000, [12000]);
    expect(comTroco).toMatchObject({ restanteCentavos: 0, trocoCentavos: 2000, quitado: true, progresso: 100 });
    expect(resumirPagamentos(10000, [10000]).quitado).toBe(true);
    expect(resumirPagamentos(10000, [9999]).quitado).toBe(false);
    expect(resumirPagamentos(0, []).quitado).toBe(false);
  });

  it("prévia do valor e troco não permitido", () => {
    expect(previaValor(3000, 5000)).toEqual({ pendenteCentavos: 2000, trocoCentavos: 0 });
    expect(previaValor(7000, 5000)).toEqual({ pendenteCentavos: 0, trocoCentavos: 2000 });
    expect(trocoNaoPermitido(7000, 5000, "N")).toBe(true);
    expect(trocoNaoPermitido(7000, 5000, "S")).toBe(false);
    expect(trocoNaoPermitido(5000, 5000, "N")).toBe(false);
  });

  it("digitação estilo caixa: primeira tecla substitui, 00, teto e backspace", () => {
    expect(digitarCentavos(5000, "1", true)).toBe(1);
    expect(digitarCentavos(1, "2")).toBe(12);
    expect(digitarCentavos(12, "00")).toBe(1200);
    expect(digitarCentavos(5000, "00", true)).toBe(0);
    expect(digitarCentavos(MAX_CENTAVOS, "9")).toBe(MAX_CENTAVOS);
    expect(digitarCentavos(10, "x")).toBe(10);
    expect(apagarCentavos(1234)).toBe(123);
  });

  it("texto livre para centavos", () => {
    expect(textoParaCentavos("1.234,56")).toBe(123456);
    expect(textoParaCentavos("12.5")).toBe(1250);
    expect(textoParaCentavos("")).toBe(0);
    expect(textoParaCentavos("abc")).toBe(0);
  });
});

describe("datas (Brasília)", () => {
  it("hoje em Brasília, não em UTC (bug do legado)", () => {
    // 10/12/2026 23:30 em Brasília = 11/12/2026 02:30 UTC.
    expect(hojeBrasilia(new Date("2026-12-11T02:30:00Z"))).toBe("2026-12-10");
    expect(hojeBrasilia(new Date("2026-12-11T03:00:00Z"))).toBe("2026-12-11");
  });

  it("soma dias, diferença e prazo ↔ vencimento", () => {
    expect(adicionarDias("2026-12-10", 30)).toBe("2027-01-09");
    expect(adicionarDias("2028-02-28", 1)).toBe("2028-02-29");
    expect(adicionarDias("inválida", 1)).toBe("");
    expect(diasEntre("2026-12-10", "2027-01-09")).toBe(30);
    expect(vencimentoDoPrazo(28, "2026-12-10")).toBe("2027-01-07");
    expect(prazoDoVencimento("2027-01-07", "2026-12-10")).toBe(28);
    expect(prazoDoVencimento("2026-12-01", "2026-12-10")).toBe(0);
  });

  it("formatos", () => {
    expect(somenteData("2025-02-01T00:00:00")).toBe("2025-02-01");
    expect(somenteData("2025-02-01T03:00:00.000Z")).toBe("2025-02-01");
    expect(somenteData(undefined)).toBe("");
    expect(formatarDataBR("2025-02-01")).toBe("01/02/2025");
    expect(formatarDataBR("")).toBe("");
    expect(dataBRParaISO("29/02/2028")).toBe("2028-02-29");
    expect(dataBRParaISO("31/02/2028")).toBe("");
    expect(dataParaApi("2026-12-10")).toBe("2026-12-10T00:00:00");
    expect(dataComFusoParaApi("2026-12-10")).toBe("2026-12-10T00:00:00-03:00");
    expect(dataParaApi("")).toBe("");
  });
});

describe("formas", () => {
  const f = (codigo: number, descricao: string, extra: Partial<ReturnType<typeof formaPadrao>> = {}) => ({ ...formaPadrao(codigo, descricao), ...extra });

  it("normaliza -1/-2 e roteia por código como o legado", () => {
    expect(normalizarCodigoForma(-1)).toBe(601);
    expect(normalizarCodigoForma(-2)).toBe(602);
    expect(normalizarCodigoForma(5)).toBe(5);
    expect([1, 7, 103, 17, 601, 602, 104, 2, 4].map(rotaDaForma)).toEqual(["valor", "cupom-especial", "delivery", "delivery", "cartao-pos", "cartao-tef", "parcelamento", "parcelamento", "parcelamento"]);
  });

  it("cliente obrigatório só com consumidor final", () => {
    expect(exigeClienteCadastrado({ ativa_cliente_venda: "S" }, "9-9999")).toBe(true);
    expect(exigeClienteCadastrado({ ativa_cliente_venda: "S" }, "")).toBe(true);
    expect(exigeClienteCadastrado({ ativa_cliente_venda: "S" }, "1-0001")).toBe(false);
    expect(exigeClienteCadastrado({ ativa_cliente_venda: "N" }, "9-9999")).toBe(false);
  });

  it("classifica: dinheiro fixo, favoritos pela ordem, demais e escondidos em ordem alfabética", () => {
    const formas = [
      f(1, "DINHEIRO"),
      f(5, "PRAZO", { favorito: "S", ordem: 2 }),
      f(104, "PIX", { favorito: "S", ordem: 1 }),
      f(9, "VALE", { escondido: "S" }),
      f(4, "BOLETO"),
      f(2, "CHEQUE"),
    ];
    const c = classificarFormas(formas);
    expect(c.dinheiro?.codigoFormaPagto).toBe(1);
    expect(c.favoritos.map((x) => x.codigoFormaPagto)).toEqual([104, 5]);
    expect(c.normais.map((x) => x.descricao)).toEqual(["BOLETO", "CHEQUE"]);
    expect(c.escondidos.map((x) => x.descricao)).toEqual(["VALE"]);
  });

  it("completa POS/TEF/PIX ausentes e acha o PIX pela descrição", () => {
    const completas = completarFormasEspeciais([f(1, "DINHEIRO"), f(30, "PIX")]);
    expect(completas.map((x) => x.codigoFormaPagto)).toEqual([1, 30, 601, 602]);
    expect(formaDoAtalho(completas, 104)?.codigoFormaPagto).toBe(30);
    expect(completarFormasEspeciais([]).map((x) => x.codigoFormaPagto)).toEqual([1, 601, 602, 104]);
    expect(capitalizarPalavras("CARTAO DE CREDITO")).toBe("Cartao De Credito");
  });
});

function lancado(over: Partial<{ forma: number; desc: string; item: number; areceber: string; valor: number; itemParcela: number; parcela: string; nsu: string; vinculado: string; operadora: string; dcp: string; venc: string }> = {}): PagamentoLancado {
  const o = { forma: 1, desc: "DINHEIRO", item: 1, areceber: "AR1", valor: 50, itemParcela: 1, parcela: "01/01", nsu: "", vinculado: "", operadora: "", dcp: "", venc: "2026-12-10T00:00:00", ...over };
  return {
    base: { N_ControleCaixa: 10, N_CodigoCupom: 5, N_Cod_FormaPagto: o.forma, N_ItemFormaPagto: o.item, Valor: o.valor, STR_DescFormaPagto: o.desc, N_CodigoAReceber: o.areceber },
    parcelamento: { ItemParcela: o.itemParcela, StrParcela: o.parcela, Prazo: 30, DataVencimento: o.venc, NumeroDocumento: "D1", NumeroDocumentoDigito: "", NossoNumero: "" },
    banco: { CodContaBancaria: 3, CodigoBanco: "", Agencia: "", Conta: "", NomeBanco: "" },
    tef: { NSU: o.nsu, Autorizacao: "A1", DescricaoDCP: o.dcp, OperadoraCartao: o.operadora, Adquirente: "", TefVinculado: o.vinculado },
  };
}

describe("mapear pagamento", () => {
  it("mapeia a resposta de /venda/formapagto", () => {
    const p = mapearPagamento(lancado({ forma: 5, desc: "PRAZO", valor: 33.33, venc: "2027-01-09T00:00:00" }), 2);
    expect(p).toMatchObject({ id: "1-AR1-2", tipo: "outro", codigoForma: 5, valorCentavos: 3333, itemParcela: 1, strParcela: "01/01", prazo: 30, dataVencimento: "2027-01-09", numeroDocumento: "D1", cheque: null, delivery: null });
    expect(p.banco.codContaBancaria).toBe(3);
  });

  it("tipo pela descrição", () => {
    expect(["DINHEIRO", "Cartão Crédito", "CARTAO", "PIX", "PRAZO"].map(tipoPelaDescricao)).toEqual(["dinheiro", "cartao", "cartao", "pix", "outro"]);
  });

  it("agrupa por ItemParcela e monta o título", () => {
    const ps = mapearPagamentos([
      lancado({ forma: 5, desc: "PRAZO", item: 2, itemParcela: 2, parcela: "01/03", valor: 10, areceber: "A" }),
      lancado({ forma: 1, item: 1, itemParcela: 1, valor: 5 }),
      lancado({ forma: 5, desc: "PRAZO", item: 2, itemParcela: 2, parcela: "02/03", valor: 10, areceber: "B" }),
      lancado({ forma: 5, desc: "PRAZO", item: 2, itemParcela: 2, parcela: "03/03", valor: 10, areceber: "C" }),
    ]);
    const g = agruparPagamentos(ps);
    expect(g.map((x) => [x.itemParcela, x.pagamentos.length, x.totalCentavos])).toEqual([
      [2, 3, 3000],
      [1, 1, 500],
    ]);
    const fmt = (c: number) => `R$ ${(c / 100).toFixed(2)}`;
    expect(tituloGrupo(g[0]!, fmt)).toBe("PRAZO Parcelado em 3x R$ 10.00");
    expect(tituloGrupo(g[1]!, fmt)).toBe("DINHEIRO - R$ 5.00");
    const cartao = agruparPagamentos(mapearPagamentos([lancado({ forma: 601, desc: "CARTAO", operadora: "VISA", dcp: "PARCELADO LOJA" })]));
    expect(tituloGrupo(cartao[0]!, fmt)).toBe("CARTAO VISA PARC. LOJA 1x");
  });

  it("regras de excluir/editar/TEF", () => {
    const dinheiro = mapearPagamento(lancado(), 0);
    expect(podeEditar(dinheiro)).toBe(false);
    expect(podeExcluir(dinheiro)).toBe(true);
    const cupom = mapearPagamento(lancado({ forma: 7, desc: "CUPOM ESPECIAL", areceber: "" }), 0);
    expect(podeExcluir(cupom)).toBe(true);
    expect(podeExcluir(mapearPagamento(lancado({ forma: 5, areceber: "" }), 0))).toBe(false);
    const tef = mapearPagamento(lancado({ forma: 602, desc: "CARTÃO TEF", nsu: "123", vinculado: "S", parcela: "01/06" }), 0);
    expect(exigeCancelamentoTEF(tef)).toBe(true);
    expect(parcelasDoLancamento(tef)).toBe(6);
    expect(exigeCancelamentoTEF(mapearPagamento(lancado({ forma: 601, desc: "CARTÃO POS", nsu: "123" }), 0))).toBe(false);
    expect(parcelasDoLancamento(mapearPagamento(lancado({ parcela: "" }), 0), 3)).toBe(3);
  });
});
