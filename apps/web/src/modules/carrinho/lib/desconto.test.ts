import { ajusteAtual, ajustePrevisto, apagar, corpoDesconto, CORPO_REMOVER_DESCONTO, digitar, entradaInicial, erroDesconto, podeAplicar, textoVisor, valorDigitado } from "./desconto";

describe("desconto", () => {
  it("dígitos viram % com uma casa ou R$ com duas, com limite de tamanho", () => {
    const pct = { digitos: "0", tipo: "percentual" as const, desconto: true };
    let d = digitar(pct, "1");
    d = digitar({ ...pct, digitos: d }, "0");
    d = digitar({ ...pct, digitos: d }, "5");
    expect(d).toBe("105");
    expect(valorDigitado({ digitos: d, tipo: "percentual" })).toBe(10.5);
    expect(textoVisor({ digitos: d, tipo: "percentual" })).toBe("10,5%");
    expect(digitar({ ...pct, digitos: "1000" }, "1")).toBe("1000");
    expect(textoVisor({ digitos: "1050", tipo: "valor" })).toBe("R$ 10,50");
    expect(apagar("1")).toBe("0");
  });

  it("prévia com sinal e validação do teto (só para desconto)", () => {
    expect(ajustePrevisto({ digitos: "100", tipo: "percentual", desconto: true }, 50)).toBe(-5);
    expect(ajustePrevisto({ digitos: "250", tipo: "valor", desconto: false }, 50)).toBe(2.5);
    expect(erroDesconto({ digitos: "1001", tipo: "percentual", desconto: true }, 50)).toMatch(/100%/);
    expect(erroDesconto({ digitos: "6000", tipo: "valor", desconto: true }, 50)).toMatch(/maior que o total/);
    expect(erroDesconto({ digitos: "6000", tipo: "valor", desconto: false }, 50)).toBeNull();
    expect(podeAplicar({ digitos: "0", tipo: "valor", desconto: true }, 50)).toBe(false);
  });

  it("corpo do PUT /venda/desconto e remoção", () => {
    expect(corpoDesconto(10, "percentual", true)).toEqual({ tipo_operacao: "DESCONTO", tipo_desconto: "%", n_desc_acre_porc_geral: 10, n_desc_acre_dinh_geral: 0 });
    expect(corpoDesconto(2.5, "valor", false)).toEqual({ tipo_operacao: "ACRESCIMO", tipo_desconto: "R$", n_desc_acre_porc_geral: 0, n_desc_acre_dinh_geral: 2.5 });
    expect(CORPO_REMOVER_DESCONTO).toEqual({ tipo_operacao: "DESCONTO", tipo_desconto: "R$", n_desc_acre_porc_geral: 0, n_desc_acre_dinh_geral: 0 });
  });

  it("ajuste atual a partir dos descontos do backend e entrada inicial", () => {
    expect(ajusteAtual({ desc_acre_porc_prod: -10, desc_acre_dinh_prod: -5, desc_acre_dinh_serv: 0, str_tipo_desconto: "%" })).toEqual({ tipo: "percentual", valor: 10, desconto: true });
    expect(ajusteAtual({ desc_acre_porc_prod: 0, desc_acre_dinh_prod: 3, desc_acre_dinh_serv: 0 })).toEqual({ tipo: "valor", valor: 3, desconto: false });
    expect(ajusteAtual({ desc_acre_porc_prod: 0, desc_acre_dinh_prod: 0, desc_acre_dinh_serv: 0 })).toBeNull();
    expect(entradaInicial({ tipo: "percentual", valor: 10, desconto: true }, { tipo: "valor", desconto: false })).toEqual({ digitos: "100", tipo: "percentual", desconto: true });
    expect(entradaInicial(null, { tipo: "valor", desconto: false })).toEqual({ digitos: "0", tipo: "valor", desconto: false });
  });
});
