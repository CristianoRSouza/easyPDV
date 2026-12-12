import { describe, expect, it } from "vitest";
import { aceita, recusa, sem } from "./_teste-util";
import {
  vendaAbertaErro,
  vendaAbertaRequisicao,
  vendaAbertaResposta,
  vendaDescontoErro,
  vendaDescontoRequisicao,
  vendaDescontoResposta,
  vendaEstornarErro,
  vendaEstornarRequisicao,
  vendaEstornarResposta,
  vendaFinalizarErro,
  vendaFinalizarRequisicao,
  vendaFinalizarResposta,
  vendaItemAddErro,
  vendaItemAddRequisicao,
  vendaItemAddResposta,
  vendaItemAtualizarRequisicao,
  vendaItemAtualizarResposta,
  vendaNovaErro,
  vendaNovaRequisicao,
  vendaNovaResposta,
} from "./venda";

const valores = {
  quantidade: 1, preco_unitario_bruto: 5, preco_unitario_liquido: 5,
  total_item_bruto: 5, desconto: 0, acrescimo: 0, total_item_liquido: 5,
};
const item = {
  n_controlecaixa: 345, n_codigocupom: 12, n_itemproduto: 3, n_codigoproduto: 10,
  str_codigoproduto: "7891234567890", str_descricao: "COCA 350", valores,
};
const totais = {
  success: true, n_controlecaixa: 345, n_codigocupom: 12,
  totais: { total_bruto: 10, total_liquido: 9, total_custo: 4, total_outros_receb: 0, qtd_itens: 2, qtd_mercadorias: 3 },
  descontos: { desc_acre_porc_prod: -10, desc_acre_dinh_prod: -1, desc_acre_porc_serv: 0, desc_acre_dinh_serv: 0, str_tipo_desconto: "%" },
};

describe("POST /venda/nova", () => {
  const resp = {
    success: true, n_codigocupom: 12, str_codigocupom: "000012", n_controlecaixa: 345, d_data: "2025-01-01T10:00:00",
    cliente: { codigo: "9-9999", nome: "CONSUMIDOR", documento: "", preferencia: "" },
    vendedor: { codigo: 1, nome: "OPERADOR" },
  };
  it("aceita o corpo do AppSidebar.tsx:117 e a resposta do VendaController.pas:209", () => {
    aceita(vendaNovaRequisicao, { n_controlecaixa: 345, n_codigooperador: 1 });
    aceita(vendaNovaResposta, resp);
    aceita(vendaNovaErro, { success: false, erro: "Caixa não está aberto ou controle inválido" });
  });
  it("recusa sem n_controlecaixa e resposta sem cliente", () => {
    recusa(vendaNovaRequisicao, { n_codigooperador: 1 }, "n_controlecaixa");
    recusa(vendaNovaResposta, sem(resp, "cliente"), "cliente");
  });
});

describe("POST /venda/aberta", () => {
  it("aceita { N_ControleCaixa } em PascalCase", () => {
    aceita(vendaAbertaRequisicao, { N_ControleCaixa: 345 });
  });
  it("aceita a venda encontrada (rotas.md §6.2)", () => {
    aceita(vendaAbertaResposta, {
      success: true, statuscode: 200, msgerro: "",
      venda: {
        Success: true, StatusCode: 200, MsgErro: "",
        Header: {
          N_CodigoCupom: 12, N_ControleCaixa: 345, D_Data: "2025-01-01T10:00:00", N_CodigoOperador: 1,
          N_CodigoVendedor: 1, NomeVendedor: "FULANO", STR_CodigoCliente: "9-9999", STR_Cliente: "CONSUMIDOR",
          STR_DoctoCliente: "", STR_PreferenciaCliente: "",
        },
        Itens: [{ n_itemproduto: 1, n_codigoproduto: 10, str_codigoproduto: "789", str_descricao: "X", str_estornado: "N", foto_base64: "", valores }],
      },
      totais,
    });
  });
  it("aceita 'sem venda' no formato seguro (decisoes.md item 3)", () => {
    aceita(vendaAbertaResposta, {
      success: true, statuscode: 200, msgerro: "",
      venda: { Success: false, StatusCode: 404, MsgErro: "Não há venda aberta", Header: { N_CodigoCupom: 0 }, Itens: [] },
      totais: null,
    });
    aceita(vendaAbertaErro, { success: false, statuscode: 400, msgerro: "N_ControleCaixa inválido" });
  });
  it("recusa a chave minúscula, resposta sem venda e 'sem venda' com cupom ≠ 0", () => {
    recusa(vendaAbertaRequisicao, { n_controlecaixa: 345 }, "N_ControleCaixa");
    recusa(vendaAbertaResposta, { success: false });
    recusa(vendaAbertaResposta, {
      success: true, statuscode: 200,
      venda: { Success: false, StatusCode: 404, Header: { N_CodigoCupom: 5 }, Itens: [] }, totais: null,
    });
  });
});

describe("POST /venda/item/add", () => {
  it("aceita o corpo do Index.tsx:458 (sem preço) e a resposta B'", () => {
    aceita(vendaItemAddRequisicao, { n_controlecaixa: 345, n_codigocupom: 12, n_codigoproduto: 10, quantidade: 2 });
    expect(aceita(vendaItemAddRequisicao, { n_controlecaixa: "345", n_codigocupom: "12", n_codigoproduto: "10" }).quantidade).toBe(1);
    aceita(vendaItemAddResposta, { success: true, statusCode: 200, msgErro: "", item, totais });
    aceita(vendaItemAddErro, { success: false, statusCode: 404, msgErro: "Produto não encontrado" });
  });
  it("recusa sem produto, quantidade zero e resposta sem item", () => {
    recusa(vendaItemAddRequisicao, { n_controlecaixa: 345, n_codigocupom: 12, quantidade: 1 }, "n_codigoproduto");
    recusa(vendaItemAddRequisicao, { n_controlecaixa: 345, n_codigocupom: 12, n_codigoproduto: 10, quantidade: 0 }, "quantidade");
    recusa(vendaItemAddResposta, { success: true, statusCode: 200, msgErro: "", totais }, "item");
  });
});

describe("PUT /venda/item", () => {
  const base = { n_controlecaixa: 345, n_codigocupom: 12, n_itemproduto: 3, n_codigoproduto: 10 };
  it("aceita alterar quantidade (Index.tsx:574) e estornar (Index.tsx:659)", () => {
    aceita(vendaItemAtualizarRequisicao, { ...base, quantidade: 3, preco: 0.0, estorno: "N" });
    aceita(vendaItemAtualizarRequisicao, { ...base, quantidade: 0, preco: 0, estorno: "S", id_liberacao: "lib-1" });
    aceita(vendaItemAtualizarResposta, { success: true, statusCode: 200, msgErro: "", item, totais });
    aceita(vendaItemAtualizarResposta, { success: true, statusCode: 200, msgErro: "" });
  });
  it("recusa quantidade 0 sem estorno e sem n_itemproduto", () => {
    recusa(vendaItemAtualizarRequisicao, { ...base, quantidade: 0, preco: 0, estorno: "N" }, "quantidade");
    recusa(vendaItemAtualizarRequisicao, { ...sem(base, "n_itemproduto"), quantidade: 1, estorno: "N" }, "n_itemproduto");
  });
});

describe("PUT /venda/desconto", () => {
  it("aceita desconto em % (Index.tsx:752) e 'remover desconto'", () => {
    aceita(vendaDescontoRequisicao, {
      n_controlecaixa: 345, n_codigocupom: 12, tipo_operacao: "DESCONTO", tipo_desconto: "%",
      n_desc_acre_porc_geral: 10, n_desc_acre_dinh_geral: 0,
    });
    aceita(vendaDescontoRequisicao, {
      n_controlecaixa: 345, n_codigocupom: 12, tipo_operacao: "DESCONTO", tipo_desconto: "R$",
      n_desc_acre_porc_geral: 0, n_desc_acre_dinh_geral: 0,
    });
  });
  it("aceita a resposta C' com totais_recalculados e itens", () => {
    aceita(vendaDescontoResposta, {
      success: true, statuscode: 200,
      desconto_aplicado: { n_controlecaixa: 345, n_codigocupom: 12, n_desc_acre_porc_geral: 10, n_desc_acre_dinh_geral: 0 },
      totais, totais_recalculados: totais, itens: [{ ...item, success: true }],
    });
    aceita(vendaDescontoErro, { success: false, statuscode: 400, erro: "Desconto acima do permitido" });
  });
  it("recusa tipo_operacao inválido, valor negativo e resposta sem totais_recalculados", () => {
    const req = { n_controlecaixa: 345, n_codigocupom: 12, tipo_desconto: "%", n_desc_acre_porc_geral: 10 };
    recusa(vendaDescontoRequisicao, { ...req, tipo_operacao: "BONUS" }, "tipo_operacao");
    recusa(vendaDescontoRequisicao, { ...req, tipo_operacao: "DESCONTO", n_desc_acre_porc_geral: -5 }, "n_desc_acre_porc_geral");
    recusa(vendaDescontoResposta, { success: true, statuscode: 200, totais }, "totais_recalculados");
    recusa(vendaDescontoErro, { success: false, statuscode: 400, msgerro: "x" }, "erro");
  });
});

describe("POST /venda/estornar", () => {
  const req = {
    n_controlecaixa: 345, n_codigocupom: 12, n_codigooperador: 1, n_codigooperador_liberacao: 1,
    motivo_cancelamento: "Cliente desistiu da compra",
  };
  it("aceita o corpo do CancelarVendaModal.tsx:110 e a resposta", () => {
    aceita(vendaEstornarRequisicao, req);
    aceita(vendaEstornarRequisicao, { ...req, id_liberacao: 42 });
    aceita(vendaEstornarResposta, {
      success: true, statusCode: 200, msgErro: "", n_controlecaixa: 345, n_codigocupom: 12, operacao: "ESTORNO",
      n_codigooperador: 1, n_codigooperador_liberacao: 1, motivo_cancelamento: req.motivo_cancelamento,
    });
    aceita(vendaEstornarErro, { success: false, statusCode: 409, msgErro: "Há TEF aprovado" });
  });
  it("normaliza id_liberacao numérico para string", () => {
    expect(aceita(vendaEstornarRequisicao, { ...req, id_liberacao: 42 }).id_liberacao).toBe("42");
  });
  it("recusa motivo curto e sem motivo", () => {
    recusa(vendaEstornarRequisicao, { ...req, motivo_cancelamento: "  curto  " }, "motivo_cancelamento");
    recusa(vendaEstornarRequisicao, sem(req, "motivo_cancelamento"), "motivo_cancelamento");
  });
});

describe("POST /venda/finalizar (nova, decisoes.md item 1)", () => {
  it("aceita { n_controlecaixa, n_codigocupom } e a resposta", () => {
    aceita(vendaFinalizarRequisicao, { n_controlecaixa: 345, n_codigocupom: 12 });
    aceita(vendaFinalizarResposta, {
      success: true, statuscode: 200, msgerro: "", n_controlecaixa: 345, n_codigocupom: 12,
      status: "closed", total_liquido: 9, total_pago: 10, troco: 1,
    });
    aceita(vendaFinalizarErro, { success: false, statuscode: 409, msgerro: "Pagamentos não cobrem o total" });
  });
  it("recusa sem cupom e status diferente de closed", () => {
    recusa(vendaFinalizarRequisicao, { n_controlecaixa: 345 }, "n_codigocupom");
    recusa(vendaFinalizarResposta, {
      success: true, statuscode: 200, msgerro: "", n_controlecaixa: 345, n_codigocupom: 12, status: "open",
    }, "status");
  });
});
