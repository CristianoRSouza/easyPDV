import { describe, expect, it } from "vitest";
import { aceita, recusa } from "./_teste-util";
import {
  clienteConsultarErro,
  clienteConsultarRequisicao,
  clienteConsultarResposta,
  clienteContaBancariaDeleteErro,
  clienteContaBancariaDeleteRequisicao,
  clienteContaBancariaDeleteResposta,
  clienteContasBancariasRequisicao,
  clienteContasBancariasResposta,
  clienteDocumentoRequisicao,
  clienteDocumentoResposta,
  clienteTelefoneErro,
  clienteTelefoneRequisicao,
  clienteTelefoneResposta,
  vendaClienteAtualizarErro,
  vendaClienteAtualizarRequisicao,
  vendaClienteAtualizarResposta,
} from "./cliente";

const clienteInfo = {
  codigo_cliente: "1-0001", nome_cliente: "FULANO", endereco: "RUA A", numero: "10", bairro: "CENTRO",
  complemento: "", documento: "12345678909", tipo_docto: "CPF", cep: "01001000", codigo_cidade: "3550308",
  cidade: "SAO PAULO", estado: "SP",
};

describe("GET /cliente/documento", () => {
  it("aceita a query do EmitirNFCeDialog.tsx:146 (com máscara e tipo minúsculo)", () => {
    expect(aceita(clienteDocumentoRequisicao, { doc: "123.456.789-09", tipo: "cpf" })).toEqual({ doc: "12345678909", tipo: "CPF" });
  });
  it("aceita encontrado e não encontrado (data: {})", () => {
    aceita(clienteDocumentoResposta, { success: true, statusCode: 200, msgErro: "", data: clienteInfo });
    aceita(clienteDocumentoResposta, { success: true, statusCode: 200, msgErro: "", data: {} });
  });
  it("recusa documento com 12 dígitos, tipo RG e data parcial", () => {
    recusa(clienteDocumentoRequisicao, { doc: "123456789012", tipo: "CPF" }, "doc");
    recusa(clienteDocumentoRequisicao, { doc: "12345678909", tipo: "RG" }, "tipo");
    recusa(clienteDocumentoResposta, { success: true, statusCode: 200, msgErro: "", data: { codigo_cliente: "1" } });
  });
});

describe("GET /cliente/telefone", () => {
  it("aceita a busca do DeliveryDialog.tsx:402 e a lista camelCase", () => {
    expect(aceita(clienteTelefoneRequisicao, { telefone: "(11) 99999-9999" }).telefone).toBe("11999999999");
    aceita(clienteTelefoneResposta, {
      success: true,
      clientes: [{ codigoCliente: "1-0001", nome: "FULANO", endereco: "RUA A", numero: "10", bairro: "CENTRO   ",
        complemento: "", codigoCidade: "3550308", cidade: "SAO PAULO", estado: "SP" }],
    });
    aceita(clienteTelefoneErro, { success: false, erro: "Nenhum cliente" });
  });
  it("recusa telefone curto e item sem codigoCliente", () => {
    recusa(clienteTelefoneRequisicao, { telefone: "99999" }, "telefone");
    recusa(clienteTelefoneResposta, { success: true, clientes: [{ nome: "X" }] }, "clientes.0.codigoCliente");
  });
});

describe("POST /cliente/consultar", () => {
  const filtros = {
    ativo: "S", excluido: "N", razao_social_ou_nome: "FULANO", razao_social: "", nome_cliente: "", palavra_chave: "",
    cpf: "", cnpj: "", codigo_cliente: "", codigo_interno: "", placa_veiculo: "", telefone: "", marca_modelo: "",
  };
  it("aceita o objeto completo do CustomerSearchDialog.tsx:52", () => {
    aceita(clienteConsultarRequisicao, filtros);
    aceita(clienteConsultarRequisicao, { telefone: "(11) 99999-9999" });
  });
  it("aceita a resposta com campos não tipados (deconto_*, status_credito...)", () => {
    aceita(clienteConsultarResposta, {
      success: true, statusCode: 200,
      data: { total: 1, clientes: [{
        codigo_cliente: "1-0001", fantasia_conjunta: "", razao_nome: "FULANO", cnpj_cpf: "12345678909", ie_rg: "",
        endereco: "RUA A", end_numero: "10", bairro: "CENTRO", complemento: "", cidade: "SAO PAULO", estado: "SP",
        cep: "01001000", fone1: "11999999999", fone2: "", fone3: "", status_cliente: "A", ativo_inativo: "ATIVO",
        fisico_juridico: "F", obs: "", credito: "500,00", status_credito: "L", cliente_desde: "01/01/2020",
        deconto_a_vista: 5, deconto_a_prazo: 0,
      }] },
    });
    aceita(clienteConsultarErro, { success: false, statusCode: 500, error: "falha" });
  });
  it("recusa busca sem nenhum filtro e cliente sem razao_nome", () => {
    recusa(clienteConsultarRequisicao, { ativo: "S", excluido: "N" });
    recusa(clienteConsultarResposta, {
      success: true, statusCode: 200, data: { total: 1, clientes: [{ codigo_cliente: "1" }] },
    }, "data.clientes.0.razao_nome");
  });
});

describe("GET /cliente/contasbancarias", () => {
  it("aceita a query do ParcelamentoDialog.tsx:501 e o array cru", () => {
    aceita(clienteContasBancariasRequisicao, { codigo_cliente: "1-0001" });
    aceita(clienteContasBancariasResposta, [{
      codigo_contabanco: 9, str_codigoconta: "C9", str_agencia: "1234", str_agencia_digito: "5", str_conta: "67890",
      str_conta_digito: "1", str_codigobanco: "001", str_nomebanco: "BB", str_comp: "018", str_c1: "",
    }]);
    aceita(clienteContasBancariasResposta, []);
  });
  it("recusa sem codigo_cliente e objeto no lugar do array", () => {
    recusa(clienteContasBancariasRequisicao, {}, "codigo_cliente");
    recusa(clienteContasBancariasResposta, { success: false });
  });
});

describe("POST /cliente/contabancaria/delete", () => {
  it("aceita a chave em MAIÚSCULAS do SelecionarContaBancariaDialog.tsx:99", () => {
    aceita(clienteContaBancariaDeleteRequisicao, { STR_CODIGOCONTA: "C9" });
    aceita(clienteContaBancariaDeleteResposta, { success: true, statuscode: 200, msgerro: "" });
    aceita(clienteContaBancariaDeleteErro, { success: false, statuscode: 404, msgerro: "Conta não encontrada" });
  });
  it("recusa a chave minúscula", () => {
    recusa(clienteContaBancariaDeleteRequisicao, { str_codigoconta: "C9" }, "STR_CODIGOCONTA");
  });
});

describe("POST /venda/cliente/atualizar", () => {
  it("aceita o corpo do Index.tsx:1164 e a resposta", () => {
    aceita(vendaClienteAtualizarRequisicao, { n_controlecaixa: 345, n_codigocupom: 12, codigo_cliente: "1-0001" });
    aceita(vendaClienteAtualizarResposta, {
      success: true, statusCode: 200, msgErro: "",
      data: { mensagem: "Cliente atualizado", n_controlecaixa: 345, n_codigocupom: 12, codigo_cliente: "1-0001" },
    });
    aceita(vendaClienteAtualizarErro, { success: false, statusCode: 409, msgErro: "Venda já tem pagamentos", data: null });
  });
  it("recusa sem codigo_cliente e com cupom zero", () => {
    recusa(vendaClienteAtualizarRequisicao, { n_controlecaixa: 345, n_codigocupom: 12 }, "codigo_cliente");
    recusa(vendaClienteAtualizarRequisicao, { n_controlecaixa: 345, n_codigocupom: 0, codigo_cliente: "1" }, "n_codigocupom");
  });
});
