import { calcularDigitoAgencia, calcularDigitoVerificador, digitoConta, digitoNumeroCheque, digitosAgencia } from "./cheque-digitos";

describe("calcularDigitoAgencia", () => {
  it("módulo 11 com pesos 9..2", () => {
    expect(calcularDigitoAgencia("1234", "341")).toBe("3");
    expect(calcularDigitoAgencia("0001", "341")).toBe("9");
    expect(calcularDigitoAgencia("3065", "001")).toBe("1");
  });

  it("resto 10 vira X no BB, P no Bradesco e 0 nos demais", () => {
    expect(calcularDigitoAgencia("0006", "001")).toBe("X");
    expect(calcularDigitoAgencia("0006", "237")).toBe("P");
    expect(calcularDigitoAgencia("0006", "341")).toBe("0");
  });

  it("vazio devolve vazio", () => {
    expect(calcularDigitoAgencia("", "001")).toBe("");
  });
});

describe("calcularDigitoVerificador", () => {
  it("módulo 11 com pesos 2..9", () => {
    expect(calcularDigitoVerificador("0000012345")).toBe("5");
    expect(calcularDigitoVerificador("0012345678")).toBe("9");
    expect(calcularDigitoVerificador("000042")).toBe("6");
    expect(calcularDigitoVerificador("000001")).toBe("9");
    expect(calcularDigitoVerificador("9")).toBe("4");
  });

  it("11 − resto ≥ 10 vira 0", () => {
    expect(calcularDigitoVerificador("123456")).toBe("0");
    expect(calcularDigitoVerificador("0")).toBe("0");
  });

  it("vazio devolve vazio", () => {
    expect(calcularDigitoVerificador("")).toBe("");
  });
});

describe("helpers de cheque", () => {
  it("agência: completa com zeros e calcula D e C1 (comp + banco + agência)", () => {
    expect(digitosAgencia("018", "001", "1")).toEqual({ agencia: "0001", agenciaD: "9", c1: "6" });
  });

  it("agência sem banco não calcula dígitos", () => {
    expect(digitosAgencia("018", "", "12a3")).toEqual({ agencia: "123", agenciaD: "", c1: "" });
  });

  it("conta (10) e nº do cheque (6) completados com zeros", () => {
    expect(digitoConta("12345")).toEqual({ conta: "0000012345", c2: "5" });
    expect(digitoNumeroCheque("42")).toEqual({ numero: "000042", c3: "6" });
    expect(digitoConta("")).toEqual({ conta: "", c2: "" });
    expect(digitoNumeroCheque("")).toEqual({ numero: "", c3: "" });
  });
});
