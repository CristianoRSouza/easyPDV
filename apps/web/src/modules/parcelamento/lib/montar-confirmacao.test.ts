import { CHEQUE_VAZIO, camposChequeFaltando, statusContaDoModo, type DadosCheque } from "./cheque";
import { montarConfirmacao, validarParcelamento, type EstadoCheque, type EstadoParcelamento } from "./montar-confirmacao";

const ESTADO: EstadoParcelamento = {
  valorCentavos: 30000,
  ativarEntrada: false,
  prazoEntrada: 0,
  dataEntrada: "2026-12-10",
  qtdeParcelas: 3,
  prazo: 30,
  dataPrimeiroVencimento: "2027-01-09",
  contaEmpresa: "",
  manterMesmoDiaMes: false,
};

const CHEQUE_OK: DadosCheque = { banco: "001", comp: "018", agencia: "0001", agenciaD: "9", c1: "6", conta: "0000012345", c2: "5", numero: "000042", c3: "6" };
const EST_CHEQUE: EstadoCheque = { dados: CHEQUE_OK, modo: "selecionado", strCodigoConta: "CC-1", codigoDono: "" };

describe("cheque", () => {
  it("lista os obrigatórios vazios (validação única)", () => {
    expect(camposChequeFaltando(CHEQUE_OK)).toEqual([]);
    expect(camposChequeFaltando({ ...CHEQUE_VAZIO, comp: "" })).toEqual(["Banco", "Comp", "Agência", "Dígito da Agência", "C1", "Conta", "C2", "Número do Cheque", "C3"]);
    expect(camposChequeFaltando({ ...CHEQUE_OK, numero: " ", c3: "" })).toEqual(["Número do Cheque", "C3"]);
  });

  it("modo → StatusConta", () => {
    expect(statusContaDoModo("inserindo")).toBe("INSERT");
    expect(statusContaDoModo("editando")).toBe("UPDATE");
    expect(statusContaDoModo("selecionado")).toBe("BROWSE");
  });
});

describe("validarParcelamento", () => {
  const base = { codigoForma: 5, estado: ESTADO, cheque: null, restanteCentavos: 30000, permitirTroco: "N" };

  it("ok", () => expect(validarParcelamento(base)).toBeNull());
  it("valor zero", () => expect(validarParcelamento({ ...base, estado: { ...ESTADO, valorCentavos: 0 } })?.titulo).toBe("Valor inválido"));
  it("forma 3 sem dono", () => expect(validarParcelamento({ ...base, codigoForma: 3, cheque: EST_CHEQUE })?.titulo).toBe("Cliente dono do cheque não informado"));
  it("cheque incompleto", () => {
    const r = validarParcelamento({ ...base, codigoForma: 2, cheque: { ...EST_CHEQUE, dados: { ...CHEQUE_OK, numero: "", c3: "" } } });
    expect(r).toEqual({ titulo: "Dados do cheque incompletos", descricao: "Preencha: Número do Cheque, C3." });
  });
  it("forma 4 sem conta", () => expect(validarParcelamento({ ...base, codigoForma: 4 })?.titulo).toBe("Conta bancária obrigatória"));
  it("troco não permitido", () => {
    expect(validarParcelamento({ ...base, estado: { ...ESTADO, valorCentavos: 30001 } })?.titulo).toBe("Troco não permitido");
    expect(validarParcelamento({ ...base, permitirTroco: "S", estado: { ...ESTADO, valorCentavos: 30001 } })).toBeNull();
  });
});

describe("montarConfirmacao", () => {
  it("prazo 3x com entrada: bloco parcelamento completo", () => {
    const r = montarConfirmacao({
      codigoForma: 5,
      estado: { ...ESTADO, ativarEntrada: true, prazoEntrada: 5, dataEntrada: "2026-12-15", manterMesmoDiaMes: true },
    });
    expect(r).toEqual({
      valor: 300,
      parcelamento: {
        FoiInformado: true,
        AtivarEntrada: true,
        PrazoDiasEntrada: 5,
        DataEntradaISO: "2026-12-15T00:00:00",
        Parcelas: 3,
        PrazoDias: 30,
        DataVencimento: "2027-01-09T00:00:00",
        ManterMesmoDiaMes: true,
      },
    });
  });

  it("ManterMesmoDiaMes real: falso quando desmarcado e nunca verdadeiro fora do prazo 30", () => {
    expect(montarConfirmacao({ codigoForma: 5, estado: ESTADO }).parcelamento.ManterMesmoDiaMes).toBe(false);
    expect(montarConfirmacao({ codigoForma: 5, estado: { ...ESTADO, prazo: 28, manterMesmoDiaMes: true } }).parcelamento.ManterMesmoDiaMes).toBe(false);
  });

  it("sem entrada não manda prazo/data da entrada", () => {
    const r = montarConfirmacao({ codigoForma: 5, estado: { ...ESTADO, prazoEntrada: 9 } });
    expect(r.parcelamento).toMatchObject({ AtivarEntrada: false, PrazoDiasEntrada: 0, DataEntradaISO: "" });
    expect(r.banco).toBeUndefined();
    expect(r.cheque).toBeUndefined();
  });

  it("forma 4: conta da empresa e id da liberação", () => {
    const r = montarConfirmacao({ codigoForma: 4, estado: { ...ESTADO, contaEmpresa: "7" }, idLiberacao: "55" });
    expect(r.banco).toEqual({ CodContaBancaria: 7 });
    expect(r.idLiberacao).toBe("55");
  });

  it("cheque de terceiro: blocos banco e cheque", () => {
    const r = montarConfirmacao({ codigoForma: 3, estado: ESTADO, cheque: { ...EST_CHEQUE, modo: "editando", codigoDono: "1-0042" } });
    expect(r.banco).toEqual({ CodContaBancaria: 0, CodigoConta: "CC-1", CodigoBanco: "001", Agencia: "0001", Digito: "9" });
    expect(r.cheque).toEqual({ C1: "6", Conta: "0000012345", C2: "5", Comp: "018", NumeroCheque: "000042", C3: "6", StatusConta: "UPDATE", ClienteDonoCH: "1-0042" });
  });

  it("cheque próprio (forma 2) não manda dono", () => {
    const r = montarConfirmacao({ codigoForma: 2, estado: ESTADO, cheque: { ...EST_CHEQUE, codigoDono: "x" } });
    expect(r.cheque?.ClienteDonoCH).toBe("");
    expect(r.cheque?.StatusConta).toBe("BROWSE");
  });
});
