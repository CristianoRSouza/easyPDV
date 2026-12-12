import { mensagemErroAdicionar, montarPagamento } from "./montar-pagamento";

describe("montarPagamento", () => {
  it("à vista: base + parcelamento padrão com a data de Brasília", () => {
    expect(montarPagamento({ nControleCaixa: 10, nCodigoCupom: 5, codigoForma: 1, valorCentavos: 12050, hoje: "2026-12-10" })).toEqual({
      base: { N_ControleCaixa: 10, N_CodigoCupom: 5, N_Cod_FormaPagto: 1, Valor: 120.5 },
      parcelamento: { FoiInformado: false, Parcelas: 1, PrazoDias: 0, DataVencimento: "2026-12-10T00:00:00" },
    });
  });

  it("mescla os blocos do diálogo (cupom especial na base, tef, liberação)", () => {
    const r = montarPagamento({
      nControleCaixa: 10,
      nCodigoCupom: 5,
      codigoForma: 7,
      valorCentavos: 1000,
      hoje: "2026-12-10",
      extras: {
        base: { FormaPagtoCupomEspecial: 3, CupomEspecialCodigo: "03", CupomEspecialDescricao: "CREDITO" },
        parcelamento: { Parcelas: 3 },
        tef: { FoiInformado: true, TefPos: "1" },
        id_liberacao: "77",
      },
    });
    expect(r.base).toMatchObject({ N_Cod_FormaPagto: 7, Valor: 10, FormaPagtoCupomEspecial: 3, CupomEspecialCodigo: "03", CupomEspecialDescricao: "CREDITO" });
    expect(r.parcelamento).toEqual({ FoiInformado: false, Parcelas: 3, PrazoDias: 0, DataVencimento: "2026-12-10T00:00:00" });
    expect(r.tef).toEqual({ FoiInformado: true, TefPos: "1" });
    expect(r.id_liberacao).toBe("77");
  });

  it("erro de FK vira aviso de conta bancária", () => {
    expect(mensagemErroAdicionar("violation of FOREIGN KEY constraint")).toMatch(/conta bancária/);
    expect(mensagemErroAdicionar("STR_CODIGOCONTA nulo")).toMatch(/conta bancária/);
    expect(mensagemErroAdicionar("Outro erro")).toBe("Outro erro");
    expect(mensagemErroAdicionar(undefined)).toBe("Erro desconhecido");
  });
});
