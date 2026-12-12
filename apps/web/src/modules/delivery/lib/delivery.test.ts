import {
  ENDERECO_VAZIO,
  ENTREGA_VAZIA,
  FORMAS_ENTREGA,
  camposEnderecoFaltando,
  erroEntrega,
  formatarTelefone,
  montarBlocoDelivery,
  passosDelivery,
  telefoneValido,
  trocoEntregaCentavos,
} from "./delivery";

const DINHEIRO = FORMAS_ENTREGA[0]!;
const PIX = FORMAS_ENTREGA[3]!;

describe("telefone", () => {
  it("aplica a máscara de 10 e 11 dígitos", () => {
    expect(formatarTelefone("")).toBe("");
    expect(formatarTelefone("1")).toBe("(1");
    expect(formatarTelefone("1198")).toBe("(11) 98");
    expect(formatarTelefone("1123456789")).toBe("(11) 2345-6789");
    expect(formatarTelefone("11923456789")).toBe("(11) 92345-6789");
    expect(formatarTelefone("119234567890")).toBe("(11) 92345-6789");
  });
  it("valida com ao menos 10 dígitos", () => {
    expect(telefoneValido("(11) 2345-678")).toBe(false);
    expect(telefoneValido("(11) 2345-6789")).toBe(true);
  });
});

describe("validações", () => {
  it("lista os obrigatórios do endereço", () => {
    expect(camposEnderecoFaltando(ENDERECO_VAZIO)).toEqual(["Nome", "Endereço", "Número", "Bairro"]);
    expect(camposEnderecoFaltando({ ...ENDERECO_VAZIO, nome: "A", endereco: "R", numero: "1", bairro: " B " })).toEqual([]);
  });
  it("no dinheiro, o valor pago precisa cobrir valor + taxa", () => {
    const entrega = { ...ENTREGA_VAZIA, forma: DINHEIRO, taxaCentavos: 500, valorPagoCentavos: 5000 };
    expect(erroEntrega(4600, entrega)).toBe("O valor a pagar deve ser maior ou igual a R$ 51,00");
    expect(erroEntrega(4500, entrega)).toBeNull();
    expect(erroEntrega(4600, { ...entrega, valorPagoCentavos: 0 })).toBeNull();
    expect(erroEntrega(4600, { ...entrega, forma: PIX })).toBeNull();
  });
  it("troco só no dinheiro", () => {
    const entrega = { ...ENTREGA_VAZIA, forma: DINHEIRO, taxaCentavos: 500, valorPagoCentavos: 10000 };
    expect(trocoEntregaCentavos(4500, entrega)).toBe(5000);
    expect(trocoEntregaCentavos(4500, { ...entrega, forma: PIX })).toBe(0);
  });
});

describe("passosDelivery", () => {
  it("inclui a seleção de cliente só quando pedida", () => {
    expect(passosDelivery(false)).toEqual(["valor", "telefone", "endereco", "entrega", "observacao"]);
    expect(passosDelivery(true)).toContain("cliente");
  });
});

describe("montarBlocoDelivery", () => {
  const endereco = {
    codigoCliente: "1-0007",
    nome: " MARIA ",
    endereco: "RUA A",
    numero: "10",
    bairro: "CENTRO",
    complemento: "",
    uf: "SP",
    cidade: "SAO PAULO",
    codigoCidade: "3550308",
  };

  it("monta o bloco com status, telefone só dígitos, forma em maiúsculas e loja", () => {
    const bloco = montarBlocoDelivery({
      valorCentavos: 4500,
      telefone: "(11) 92345-6789",
      endereco,
      status: "selecionado",
      entrega: { taxaCentavos: 500, forma: DINHEIRO, valorPagoCentavos: 10000, motoboy: "3" },
      observacao: " tocar campainha ",
      codigoLoja: 2,
    });
    expect(bloco).toEqual({
      FoiInformado: true,
      Observacao: "tocar campainha",
      FormaPagtoTexto: "DINHEIRO",
      ValorParaTroco: 50,
      TaxaEntrega: 5,
      ValorPago: 100,
      CodigoMotoboy: 3,
      StatusCliente: "BROWSE",
      CodigoCliente: "1-0007",
      NomeCliente: "MARIA",
      CodigoCidade: "3550308",
      Endereco: "RUA A",
      Bairro: "CENTRO",
      Complemento: "",
      Telefone: "11923456789",
      NumeroEndereco: "10",
      CodigoLoja: 2,
    });
  });

  it("fora do dinheiro não manda valor pago nem troco; inserindo → INSERT, editando → EDIT", () => {
    const base = {
      valorCentavos: 4500,
      telefone: "1123456789",
      endereco,
      entrega: { taxaCentavos: 0, forma: PIX, valorPagoCentavos: 9999, motoboy: "" },
      observacao: "",
      codigoLoja: 1,
    };
    const insert = montarBlocoDelivery({ ...base, status: "inserindo" });
    expect(insert).toMatchObject({ StatusCliente: "INSERT", FormaPagtoTexto: "PIX", ValorPago: 0, ValorParaTroco: 0, CodigoMotoboy: 0 });
    expect(montarBlocoDelivery({ ...base, status: "editando" }).StatusCliente).toBe("EDIT");
  });
});
