import type { ItemPendenteNcm } from "@easypdv/shared";
import { emailValido, erroDocumento, mascararCep, mascararCpfCnpj, tipoDocumento, validarCNPJ, validarCPF, validarCPFouCNPJ } from "./documento";
import { erroFormulario, erroJustificativa, FORMULARIO_VAZIO, formatarChaveAcesso, montarDadosFormulario } from "./formulario";
import { mascararNcm, montarItensCorrecao, ncmCompleto } from "./ncm";

describe("documento", () => {
  it("valida CPF e CNPJ pelos dígitos verificadores", () => {
    expect(validarCPF("529.982.247-25")).toBe(true);
    expect(validarCPF("529.982.247-24")).toBe(false);
    expect(validarCPF("111.111.111-11")).toBe(false);
    expect(validarCNPJ("11.222.333/0001-81")).toBe(true);
    expect(validarCNPJ("11.222.333/0001-80")).toBe(false);
    expect(validarCNPJ("00000000000000")).toBe(false);
    expect(validarCPFouCNPJ("52998224725")).toBe(true);
    expect(validarCPFouCNPJ("123")).toBe(false);
  });

  it("tipo, máscaras e e-mail", () => {
    expect(tipoDocumento("52998224725")).toBe("CPF");
    expect(tipoDocumento("11222333000181")).toBe("CNPJ");
    expect(tipoDocumento("1234")).toBeNull();
    expect(mascararCpfCnpj("52998224725")).toBe("529.982.247-25");
    expect(mascararCpfCnpj("5299822")).toBe("529.982.2");
    expect(mascararCpfCnpj("11222333000181")).toBe("11.222.333/0001-81");
    expect(mascararCep("01310100")).toBe("01310-100");
    expect(mascararCep("013")).toBe("013");
    expect(emailValido("a@b.com")).toBe(true);
    expect(emailValido("a@b")).toBe(false);
  });

  it("erroDocumento: vazio ok, tamanho errado e inválido", () => {
    expect(erroDocumento("")).toBeNull();
    expect(erroDocumento("123")).toMatch(/11 dígitos/);
    expect(erroDocumento("52998224724")).toMatch(/inválido/);
    expect(erroDocumento("529.982.247-25")).toBeNull();
  });
});

describe("formulário da emissão", () => {
  it("manda só os campos preenchidos; 'sem' vira 'nenhuma'", () => {
    expect(montarDadosFormulario(FORMULARIO_VAZIO, "sem")).toEqual({ tipo_impressao: "nenhuma" });
    const dados = montarDadosFormulario({ ...FORMULARIO_VAZIO, cpfCnpj: "529.982.247-25", email: " x@y.com ", nomeCliente: " Ana ", endereco: "Rua X" }, "completa");
    expect(dados).toEqual({ tipo_impressao: "completa", documento: "52998224725", email: "x@y.com", nome_cliente: "Ana" });
  });

  it("endereço só com 'incluir endereço' marcado; CEP só dígitos", () => {
    const dados = montarDadosFormulario(
      { ...FORMULARIO_VAZIO, incluirEndereco: true, endereco: "Rua X", numero: "10", bairro: "Centro", cidade: "SAO PAULO", codCidade: "3550308", uf: "SP", cep: "01310-100" },
      "resumida",
    );
    expect(dados).toMatchObject({ incluir_endereco_entrega: true, endereco: "Rua X", numero: "10", bairro: "Centro", cidade: "SAO PAULO", cod_cidade: "3550308", uf: "SP", cep: "01310100", complemento: "" });
  });

  it("valida documento e e-mail (obrigatório no tipo e-mail)", () => {
    expect(erroFormulario(FORMULARIO_VAZIO, "completa")).toBeNull();
    expect(erroFormulario(FORMULARIO_VAZIO, "email")).toMatch(/e-mail/);
    expect(erroFormulario({ ...FORMULARIO_VAZIO, email: "ruim" }, "completa")).toMatch(/E-mail inválido/);
    expect(erroFormulario({ ...FORMULARIO_VAZIO, cpfCnpj: "52998224724" }, "completa")).toMatch(/inválido/);
  });

  it("justificativa 15..255 e chave de acesso", () => {
    expect(erroJustificativa("curta")).toMatch(/ao menos 15/);
    expect(erroJustificativa("   cliente desistiu da compra   ")).toBeNull();
    expect(erroJustificativa("x".repeat(256))).toMatch(/no máximo 255/);
    expect(formatarChaveAcesso("12345678")).toBe("1234 5678");
  });
});

const item = (n: number): ItemPendenteNcm => ({
  n_codigoproduto: 100 + n,
  str_codigoproduto: String(100 + n),
  str_descricao: `Produto ${n}`,
  str_ncm: "",
  n_totalitem: 10,
  n_controlecaixa: 5,
  n_codigocupom: 9,
  n_controleorcamento: 0,
  n_codigoorcamento: 0,
  n_itemproduto: n,
});

describe("NCM", () => {
  it("máscara e completo", () => {
    expect(mascararNcm("12345678")).toBe("1234.56.78");
    expect(mascararNcm("12345")).toBe("1234.5");
    expect(mascararNcm("1234567890")).toBe("1234.56.78");
    expect(ncmCompleto("1234.56.78")).toBe(true);
    expect(ncmCompleto("1234.56")).toBe(false);
  });

  it("monta só os NCMs completos e validados", () => {
    const r = montarItensCorrecao([item(1), item(2)], { 1: "2202.10.00", 2: "12" }, { 1: { validando: false, valido: true, mensagem: "" } });
    expect(r).toEqual({
      ok: true,
      itens: [{ n_codigoproduto: 101, ncm: "22021000", n_controlecaixa: 5, n_codigocupom: 9, n_itemproduto: 1, n_controleorcamento: 0, n_codigoorcamento: 0, n_itemorcamento: 0 }],
    });
  });

  it("recusa NCM não validado ou nenhum NCM", () => {
    const naoValidado = montarItensCorrecao([item(1)], { 1: "2202.10.00" }, { 1: { validando: false, valido: false, mensagem: "Inativo" } });
    expect(naoValidado.ok).toBe(false);
    if (!naoValidado.ok) expect(naoValidado.erro).toMatch(/Inativo/);
    const nenhum = montarItensCorrecao([item(1)], {}, {});
    expect(nenhum).toEqual({ ok: false, erro: "Preencha pelo menos um NCM válido antes de salvar." });
  });
});
