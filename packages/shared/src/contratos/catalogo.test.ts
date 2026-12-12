import { describe, expect, it } from "vitest";
import { aceita, recusa } from "./_teste-util";
import {
  adquirentesCartaoResposta,
  bancosResposta,
  cbsUfErro,
  cbsUfResposta,
  cidadeRequisicao,
  cidadeResposta,
  comandasPdvErro,
  comandasPdvResposta,
  contasBancariasErro,
  contasBancariasResposta,
  formasPagamentoPdvErro,
  formasPagamentoPdvRequisicao,
  formasPagamentoPdvResposta,
  motoboyListaResposta,
  nfceFormasPagamentoErro,
  nfceFormasPagamentoResposta,
  operadorasCartaoRequisicao,
  operadorasCartaoResposta,
  planosCartaoRequisicao,
  planosCartaoResposta,
  preferenciasFormaPagtoErro,
  preferenciasFormaPagtoRequisicao,
  preferenciasFormaPagtoResposta,
  preferenciasRestaurarPadraoRequisicao,
  preferenciasRestaurarPadraoResposta,
  produtosPdvErro,
  produtosPdvResposta,
} from "./catalogo";

describe("GET /produtos/pdv", () => {
  it("aceita o array cru do ProdutoController.pas:85", () => {
    aceita(produtosPdvResposta, [
      { codigoProduto: 10, codigoBarras: "7891234567890", descricao: "COCA 350", precoVenda: 5.5, unidade: "UN", foto: "" },
    ]);
    aceita(produtosPdvResposta, []);
    aceita(produtosPdvErro, { success: false, error: "falha" });
  });
  it("recusa envelope no lugar do array e item sem precoVenda", () => {
    recusa(produtosPdvResposta, { success: true, data: [] });
    recusa(produtosPdvResposta, [{ codigoProduto: 10, codigoBarras: "", descricao: "X", unidade: "UN", foto: "" }], "0.precoVenda");
  });
});

describe("GET /comandas/pdv", () => {
  it("aceita o array do ComandaController.pas:74 e o erro []", () => {
    aceita(comandasPdvResposta, [
      { id: "5", numeroComanda: "12", numeroMesa: "3", nomeCliente: "JOAO", tempoAberto: 42, valorTotal: 87.9 },
    ]);
    aceita(comandasPdvErro, []);
  });
  it("recusa item sem numeroComanda", () => {
    recusa(comandasPdvResposta, [{ id: "5", numeroMesa: "3", nomeCliente: "", tempoAberto: 1, valorTotal: 1 }], "0.numeroComanda");
  });
});

describe("POST /formapagto/pdv", () => {
  it("aceita o corpo com zeros do useFormasPagamento.ts:25 e corpo vazio", () => {
    expect(aceita(formasPagamentoPdvRequisicao, { codigoTerminal: 0, codigoOperador: 0 })).toEqual({ codigoTerminal: 0, codigoOperador: 0 });
    expect(aceita(formasPagamentoPdvRequisicao, {})).toEqual({ codigoTerminal: 0, codigoOperador: 0 });
  });
  it("aceita o array com códigos virtuais -1/-2", () => {
    aceita(formasPagamentoPdvResposta, [
      { codigoFormaPagto: 1, descricao: "DINHEIRO", permitir_troco: "S", ativa_cliente_venda: "N", favorito: "S", escondido: "N", ordem: 0 },
      { codigoFormaPagto: -2, descricao: "CARTÃO TEF", permitir_troco: "N", ativa_cliente_venda: "N", favorito: "N", escondido: "N", ordem: 999 },
    ]);
    aceita(formasPagamentoPdvErro, { erro: "sem terminal" });
  });
  it("recusa flag fora de S/N", () => {
    recusa(formasPagamentoPdvResposta, [
      { codigoFormaPagto: 1, descricao: "DINHEIRO", permitir_troco: "SIM", ativa_cliente_venda: "N", favorito: "N", escondido: "N", ordem: 0 },
    ], "0.permitir_troco");
  });
});

describe("POST /preferencias/formapagto", () => {
  const req = { codigoFormaPagto: 601, codigoTerminal: 0, codigoOperador: 0, favorito: "S", escondido: "N", ordem: 2 };
  it("aceita favoritar (useFormasPagamentoPreferencias.ts:73) com código 601", () => {
    aceita(preferenciasFormaPagtoRequisicao, req);
    aceita(preferenciasFormaPagtoRequisicao, { ...req, codigoFormaPagto: -1 });
    aceita(preferenciasFormaPagtoResposta, { success: true });
    aceita(preferenciasFormaPagtoErro, { success: false, msgerro: "Forma inexistente" });
  });
  it("recusa favorito e escondido juntos, e sem codigoFormaPagto", () => {
    recusa(preferenciasFormaPagtoRequisicao, { ...req, escondido: "S" }, "escondido");
    const { codigoFormaPagto: _, ...semCodigo } = req;
    recusa(preferenciasFormaPagtoRequisicao, semCodigo, "codigoFormaPagto");
  });
});

describe("POST /preferencias/formapagto/restaurar-padrao", () => {
  it("aceita o corpo com zeros e a resposta", () => {
    aceita(preferenciasRestaurarPadraoRequisicao, { codigoTerminal: 0, codigoOperador: 0 });
    aceita(preferenciasRestaurarPadraoResposta, { success: true, msgerro: "" });
  });
  it("recusa codigoTerminal não numérico", () => {
    recusa(preferenciasRestaurarPadraoRequisicao, { codigoTerminal: "abc" }, "codigoTerminal");
  });
});

describe("GET /nfce/formapagto", () => {
  it("aceita a lista de tPag", () => {
    aceita(nfceFormasPagamentoResposta, {
      success: true, statuscode: 200, msgerro: "",
      data: [{ str_codigo_formapgto: "01", str_formapgto: "Dinheiro" }],
    });
    aceita(nfceFormasPagamentoErro, { success: false, msgerro: "erro" });
  });
  it("recusa sucesso sem data e código numérico", () => {
    recusa(nfceFormasPagamentoResposta, { success: true }, "data");
    recusa(nfceFormasPagamentoResposta, { success: true, data: [{ str_codigo_formapgto: 1, str_formapgto: "X" }] }, "data.0.str_codigo_formapgto");
  });
});

describe("GET /bancos, /adquirentecartao, /operadoracartao, /planocartao", () => {
  it("aceita os arrays crus", () => {
    aceita(bancosResposta, [{ str_codigobanco: "001", str_nomebanco: "BANCO DO BRASIL" }]);
    aceita(adquirentesCartaoResposta, [{ str_id: "ADQ1", str_adquirente: "STONE", str_padrao: "S" }]);
    aceita(operadorasCartaoRequisicao, { str_id: "ADQ1" });
    aceita(operadorasCartaoResposta, [{ n_codigoopcartao: "3", str_descricao: "VISA" }]);
    aceita(planosCartaoRequisicao, { n_codigoopcartao: "3", str_id: "ADQ1" });
    aceita(planosCartaoResposta, [{
      n_codigodcp: "3", str_descricaodcp: "PARCELADO LOJA", n_parcela: "6", n_tarifa: "2.5",
      n_tipo_calculo_d_pgto: "1", n_dias_pagto: "30", n_codigocontabanco: "2",
    }]);
  });
  it("recusa banco sem nome, operadora sem str_id, plano com número e query sem bandeira", () => {
    recusa(bancosResposta, [{ str_codigobanco: "001" }], "0.str_nomebanco");
    recusa(operadorasCartaoRequisicao, {}, "str_id");
    recusa(operadorasCartaoResposta, [{ n_codigoopcartao: 3, str_descricao: "VISA" }], "0.n_codigoopcartao");
    recusa(planosCartaoRequisicao, { str_id: "ADQ1" }, "n_codigoopcartao");
    recusa(adquirentesCartaoResposta, [{ str_id: "A", str_adquirente: "X", str_padrao: true }], "0.str_padrao");
  });
});

describe("GET /contas_bancarias", () => {
  it("aceita a resposta família B", () => {
    aceita(contasBancariasResposta, {
      success: true, statusCode: 200, msgErro: "",
      data: { total: 1, contas_bancarias: [{ codigo_contabanco: 2, descricao_completa: "BB - 1234 / 5678-9" }] },
    });
    aceita(contasBancariasErro, { success: false, statusCode: 500, msgErro: "falha" });
  });
  it("recusa sem data.contas_bancarias", () => {
    recusa(contasBancariasResposta, { success: true, data: { total: 0 } }, "data.contas_bancarias");
  });
});

describe("GET /cbs/uf e /cidade", () => {
  it("aceita UFs e cidades", () => {
    aceita(cbsUfResposta, { success: true, statuscode: 200, msgerro: "", data: [{ codigo: 35, sigla: "SP", nome: "São Paulo" }] });
    aceita(cbsUfErro, { success: false, statuscode: 500, msgerro: "x" });
    expect(aceita(cidadeRequisicao, { uf: "sp" }).uf).toBe("SP");
    aceita(cidadeResposta, {
      success: true, statuscode: 200, msgerro: "",
      data: [{ str_codigocidade: "3550308", str_estado: "SP", str_cidade: "SAO PAULO", str_cep: "01001000" }],
    });
  });
  it("recusa UF com 3 letras e cidade sem nome", () => {
    recusa(cidadeRequisicao, { uf: "SPX" }, "uf");
    recusa(cidadeRequisicao, {}, "uf");
    recusa(cidadeResposta, {
      success: true, statuscode: 200, msgerro: "", data: [{ str_codigocidade: "1", str_estado: "SP", str_cep: "" }],
    }, "data.0.str_cidade");
  });
});

describe("GET /motoboy/lista", () => {
  it("aceita a lista do useMotoboys.ts", () => {
    aceita(motoboyListaResposta, { success: true, motoboys: [{ codigoFuncionario: 4, nomeCompleto: "PEDRO" }] });
  });
  it("recusa motoboy com código string", () => {
    recusa(motoboyListaResposta, { success: true, motoboys: [{ codigoFuncionario: "4", nomeCompleto: "P" }] }, "motoboys.0.codigoFuncionario");
  });
});
