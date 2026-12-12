import { describe, expect, it } from "vitest";
import { chaveAcessoValida, cnfAceitavel, desmontarChaveAcesso, dvModulo11, gerarCNF, montarChaveAcesso } from "./chave-acesso";

describe("dvModulo11", () => {
  it("bate com o exemplo do Manual de Integração (soma 644, resto 6, DV 5)", () => {
    expect(dvModulo11("5206043300991100250655012000000780026730161")).toBe(5);
  });

  it("resto 0 ou 1 dá DV 0", () => {
    // "0" → soma 0 → resto 0; "5" → 5×2 = 10 → resto 10 → DV 1; "6" → 12 → resto 1 → DV 0.
    expect(dvModulo11("0")).toBe(0);
    expect(dvModulo11("6")).toBe(0);
    expect(dvModulo11("5")).toBe(1);
  });

  it("recicla os pesos 2..9 da direita para a esquerda", () => {
    // 1×9 + 1×8 + ... + 1×2 + 1×2 (nono dígito volta ao peso 2) = 44+2 = 46 → resto 2 → DV 9.
    expect(dvModulo11("111111111")).toBe(9);
  });

  it("recusa base com não dígitos", () => {
    expect(() => dvModulo11("12a")).toThrow();
  });
});

describe("montarChaveAcesso", () => {
  const partes = { cUF: 35, anoMes: "2612", cnpj: "11222333000181", modelo: 65, serie: 1, numero: 123, tpEmis: 1, cNF: 4567890 };

  it("monta 44 dígitos na ordem do leiaute, com DV correto", () => {
    const chave = montarChaveAcesso(partes);
    expect(chave).toHaveLength(44);
    expect(chave.slice(0, 43)).toBe("35" + "2612" + "11222333000181" + "65" + "001" + "000000123" + "1" + "04567890");
    expect(Number(chave[43])).toBe(dvModulo11(chave.slice(0, 43)));
    expect(chaveAcessoValida(chave)).toBe(true);
    expect(desmontarChaveAcesso(chave)).toMatchObject({ ...partes, dv: Number(chave[43]) });
  });

  it("detecta chave adulterada", () => {
    const chave = montarChaveAcesso(partes);
    const outro = chave.slice(0, 43) + String((Number(chave[43]) + 1) % 10);
    expect(chaveAcessoValida(outro)).toBe(false);
    expect(chaveAcessoValida("123")).toBe(false);
  });

  it("valida as partes", () => {
    expect(() => montarChaveAcesso({ ...partes, anoMes: "2613" })).toThrow(/Mês/);
    expect(() => montarChaveAcesso({ ...partes, cnpj: "123" })).toThrow(/CNPJ/);
    expect(() => montarChaveAcesso({ ...partes, serie: 1000 })).toThrow(/série/);
    expect(() => montarChaveAcesso({ ...partes, numero: 0 })).toThrow(/Número/);
    expect(() => montarChaveAcesso({ ...partes, cNF: 123 })).toThrow(/cNF/); // cNF igual ao nNF
  });
});

describe("cNF", () => {
  it("recusa igual ao nNF, dígitos repetidos e sequências", () => {
    expect(cnfAceitavel(123, 123)).toBe(false);
    expect(cnfAceitavel(11111111, 5)).toBe(false);
    expect(cnfAceitavel(12345678, 5)).toBe(false);
    expect(cnfAceitavel(100_000_000, 5)).toBe(false);
    expect(cnfAceitavel(48151623, 5)).toBe(true);
  });

  it("gerarCNF sorteia de novo quando o sorteio é inválido", () => {
    const sorteios = [0.00000123, 0.48151623]; // 1º dá 123 (= nNF), 2º é aceito
    const cnf = gerarCNF(123, () => sorteios.shift()!);
    expect(cnf).toBe(48151623);
  });
});
