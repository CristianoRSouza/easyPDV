import { describe, expect, it } from "vitest";
import { aceita, recusa, sem } from "./_teste-util";
import {
  vendaFormaPagtoAddErro,
  vendaFormaPagtoAddRequisicao,
  vendaFormaPagtoAddResposta,
  vendaFormaPagtoCreditoVerificarRequisicao,
  vendaFormaPagtoCreditoVerificarResposta,
  vendaFormaPagtoDeleteRequisicao,
  vendaFormaPagtoDeleteResposta,
  vendaFormaPagtoEditRequisicao,
  vendaFormaPagtoEditResposta,
  vendaFormaPagtoListarErro,
  vendaFormaPagtoListarRequisicao,
  vendaFormaPagtoListarResposta,
  vendaFormaPagtoPrazoRequisicao,
  vendaFormaPagtoPrazoResposta,
} from "./pagamento";

/** Corpo exatamente como o construtor do delphiApi.ts:1057 monta (dinheiro). */
const addLegadoDinheiro = {
  base: { N_ControleCaixa: 345, N_CodigoCupom: 12, N_Cod_FormaPagto: 1, Valor: 10.0, FormaPagtoCupomEspecial: 0 },
  parcelamento: {
    FoiInformado: false, AtivarEntrada: false, PrazoDiasEntrada: 0, DataEntradaISO: "", Parcelas: 1, PrazoDias: 0,
    DataVencimento: "2025-01-01T00:00:00", ManterMesmoDiaMes: true,
  },
  banco: { CodContaBancaria: 0, CodigoConta: "", CodigoBanco: "", Agencia: "", Digito: "" },
  cheque: { C1: "", Conta: "", C2: "", Comp: "", NumeroCheque: "", C3: "", StatusConta: "BROWSE", ClienteDonoCH: "" },
  tef: { FoiInformado: false, TefPos: "", Autorizacao: "", NSU: "", IDAdquirente: "", CodigoDCP: 0, CodigoOpCartao: 0 },
  delivery: {
    FoiInformado: false, Observacao: "", FormaPagtoTexto: "", ValorParaTroco: 0, TaxaEntrega: 0, ValorPago: 0,
    CodigoMotoboy: 0, StatusCliente: "BROWSE", CodigoCliente: "", NomeCliente: "", CodigoCidade: "", Endereco: "",
    Bairro: "", Complemento: "", Telefone: "", NumeroEndereco: "", CodigoLoja: 0,
  },
};

const pagamentoLancado = {
  base: { N_ControleCaixa: 345, N_CodigoCupom: 12, N_Cod_FormaPagto: 4, N_ItemFormaPagto: 1, Valor: 50, STR_DescFormaPagto: "BOLETO", N_CodigoAReceber: "000123" },
  parcelamento: { ItemParcela: 1, StrParcela: "01/03", Prazo: 30, DataVencimento: "2025-02-01T00:00:00", NumeroDocumento: "", NumeroDocumentoDigito: "", NossoNumero: "" },
  banco: { CodContaBancaria: 1, CodigoBanco: "001", Agencia: "1234", Conta: "5678", NomeBanco: "BB", CodigoConta: "" },
  tef: { NSU: "", Autorizacao: "", IDAdquirente: "", CodigoDCP: 0, DescricaoDCP: "", OperadoraCartao: "", Adquirente: "", CodPixE2E: "", TefVinculado: "" },
};

describe("GET /venda/formapagto", () => {
  it("aceita a query (números como string) e a lista de parcelas", () => {
    expect(aceita(vendaFormaPagtoListarRequisicao, { n_controlecaixa: "345", n_codigocupom: "12" })).toEqual({ n_controlecaixa: 345, n_codigocupom: 12 });
    aceita(vendaFormaPagtoListarResposta, { success: true, statuscode: 200, msgerro: "", data: [pagamentoLancado] });
    aceita(vendaFormaPagtoListarResposta, { success: true, statuscode: 200, msgerro: "", data: [] });
  });
  it("aceita parcela de delivery (bloco lido e não tipado)", () => {
    aceita(vendaFormaPagtoListarResposta, {
      success: true, statuscode: 200, msgerro: "",
      data: [{
        ...pagamentoLancado,
        cheque: { CodigoClienteDonoCH: "", ClienteDonoCH: "" },
        delivery: {
          Observacao: "", FormaPagtoTexto: "DINHEIRO", ValorParaTroco: 0, Entrega: "", ValorEntrega: 5, CodigoMotoboy: 4,
          NomeMotoboy: "PEDRO", TotalFrete: 5, Status: "", StatusTexto: "",
          Cliente: { CodigoCliente: "1-0001", NomeCliente: "FULANO", Documento: "", TipoDocto: "", Endereco: "RUA A",
            Numero: "10", Bairro: "CENTRO", Complemento: "", Cep: "", CodigoCidade: "3550308", Cidade: "SAO PAULO", Estado: "SP" },
        },
      }],
    });
    aceita(vendaFormaPagtoListarErro, { success: false, statuscode: 400, msgerro: "Venda não encontrada" });
  });
  it("recusa query sem cupom e parcela sem ItemParcela", () => {
    recusa(vendaFormaPagtoListarRequisicao, { n_controlecaixa: "345" }, "n_codigocupom");
    recusa(vendaFormaPagtoListarResposta, {
      success: true, statuscode: 200, msgerro: "",
      data: [{ ...pagamentoLancado, parcelamento: sem(pagamentoLancado.parcelamento, "ItemParcela") }],
    }, "data.0.parcelamento.ItemParcela");
  });
});

describe("POST /venda/formapagto/add", () => {
  it("aceita o corpo completo do legado (dinheiro)", () => {
    aceita(vendaFormaPagtoAddRequisicao, addLegadoDinheiro);
  });
  it("aceita cartão POS (CheckoutScreen.tsx:780) com TefPos string e campos novos da V2", () => {
    const saida = aceita(vendaFormaPagtoAddRequisicao, {
      ...addLegadoDinheiro,
      base: { ...addLegadoDinheiro.base, N_Cod_FormaPagto: 601, Valor: 30 },
      tef: {
        FoiInformado: true, TefPos: "1", Autorizacao: "A1B2", NSU: "123456", IDAdquirente: "ADQ1", CodigoDCP: 2, CodigoOpCartao: 3,
        Adquirente: "STONE", Bandeira: "VISA", CvDocNsu: "123456",
      },
      id_liberacao: "lib-9",
    });
    expect(saida.tef.TefPos).toBe("1");
    expect(saida.tef.Bandeira).toBe("VISA");
  });
  it("aceita corpo mínimo do web novo e completa os blocos com os defaults do legado", () => {
    const saida = aceita(vendaFormaPagtoAddRequisicao, {
      base: { N_ControleCaixa: 345, N_CodigoCupom: 12, N_Cod_FormaPagto: 7, Valor: 10, FormaPagtoCupomEspecial: 3,
        CupomEspecialCodigo: "03", CupomEspecialDescricao: "Cartão de Crédito" },
      parcelamento: { ManterMesmoDiaMes: false, DataVencimento: "2025-01-01" },
    });
    expect(saida.parcelamento).toMatchObject({ Parcelas: 1, ManterMesmoDiaMes: false, FoiInformado: false });
    expect(saida.cheque.StatusConta).toBe("BROWSE");
    expect(saida.delivery.StatusCliente).toBe("BROWSE");
    expect(saida.tef.TefPos).toBe("");
  });
  it("aceita TefPos numérico e flags 'S'/'N'", () => {
    const saida = aceita(vendaFormaPagtoAddRequisicao, {
      ...addLegadoDinheiro,
      tef: { ...addLegadoDinheiro.tef, TefPos: 0, FoiInformado: "N" },
    });
    expect(saida.tef.TefPos).toBe("0");
    expect(saida.tef.FoiInformado).toBe(false);
  });
  it("aceita a resposta e o erro", () => {
    aceita(vendaFormaPagtoAddResposta, {
      success: true, statuscode: 200, msgerro: "", n_controlecaixa: 345, n_codigocupom: 12, n_cod_formapagto: 1,
      str_descformapagto: "DINHEIRO", valor: 10, parcelas: 1, prazodias: 0, datavencimento: "2025-01-01T00:00:00",
      n_itemformapagto: 1, n_codigoareceber: "000124",
    });
    aceita(vendaFormaPagtoAddErro, { success: false, statuscode: 400, msgerro: "FOREIGN KEY STR_CODIGOCONTA" });
  });
  it("recusa sem base, valor zero, TefPos inválido e data malformada", () => {
    recusa(vendaFormaPagtoAddRequisicao, sem(addLegadoDinheiro, "base"), "base");
    recusa(vendaFormaPagtoAddRequisicao, { ...addLegadoDinheiro, base: { ...addLegadoDinheiro.base, Valor: 0 } }, "base.Valor");
    recusa(vendaFormaPagtoAddRequisicao, { ...addLegadoDinheiro, tef: { ...addLegadoDinheiro.tef, TefPos: "2" } }, "tef.TefPos");
    recusa(vendaFormaPagtoAddRequisicao, {
      ...addLegadoDinheiro, parcelamento: { ...addLegadoDinheiro.parcelamento, DataVencimento: "01/01/2025" },
    }, "parcelamento.DataVencimento");
  });
});

describe("POST /venda/formapagto/delete", () => {
  it("aceita o corpo do CheckoutScreen.tsx:1301 (com n_codigoareceber vazio na forma 7)", () => {
    aceita(vendaFormaPagtoDeleteRequisicao, { n_controlecaixa: 345, n_codigocupom: 12, n_cod_formapagto: 7, n_itemformapagto: 2, n_codigoareceber: "" });
    aceita(vendaFormaPagtoDeleteResposta, {
      success: true, statuscode: 200, msgerro: "", operacao: "DELETE", n_controlecaixa: 345, n_codigocupom: 12,
      n_itemformapagto: 2, n_cod_formapagto: 7, n_codigoareceber: "",
    });
  });
  it("recusa sem n_itemformapagto", () => {
    recusa(vendaFormaPagtoDeleteRequisicao, { n_controlecaixa: 345, n_codigocupom: 12, n_cod_formapagto: 7 }, "n_itemformapagto");
  });
});

describe("POST /venda/formapagto/edit", () => {
  const req = {
    N_ControleCaixa: 345, N_CodigoCupom: 12, N_ItemFormaPagto: 1, N_CodigoAReceber: "000123", Valor: 25,
    DataVencimento: "2025-02-01T15:00:00.000Z", NumeroDocumento: "DOC1", CodContaBancaria: 1,
  };
  it("aceita ISO completo com fuso (CheckoutScreen.tsx:1408) e a resposta", () => {
    aceita(vendaFormaPagtoEditRequisicao, req);
    aceita(vendaFormaPagtoEditRequisicao, sem(req, "CodContaBancaria"));
    expect(vendaFormaPagtoEditRequisicao.parse({ ...req, id_liberacao: 7 }).id_liberacao).toBe("7");
    aceita(vendaFormaPagtoEditResposta, { success: true, statuscode: 200, msgerro: "", valor: 25, datavencimento: "2025-02-01T00:00:00" });
  });
  it("recusa sem DataVencimento e em camelCase", () => {
    recusa(vendaFormaPagtoEditRequisicao, sem(req, "DataVencimento"), "DataVencimento");
    recusa(vendaFormaPagtoEditRequisicao, { n_controlecaixa: 345 }, "N_ControleCaixa");
  });
});

describe("POST /venda/formapagto/prazo", () => {
  it("aceita o corpo do CheckoutScreen.tsx:554 e a resposta com ativa_forma_cad", () => {
    aceita(vendaFormaPagtoPrazoRequisicao, {
      n_cod_forma_pagto: 4, parcela: 1, ultimo_prazo: 0, prazo_base: 0, valor_entrada: 0,
      str_codigocliente: "9-9999", n_codigodetalhespagto: 0,
    });
    aceita(vendaFormaPagtoPrazoResposta, {
      success: true, statuscode: 200, msgerro: "",
      data: { prazo: 30, qtde_parcelas: 3, data_hoje: "2025-01-01T00:00:00", ativa_forma_cad: true },
    });
  });
  it("recusa sem n_cod_forma_pagto e resposta sem data_hoje", () => {
    recusa(vendaFormaPagtoPrazoRequisicao, { parcela: 1 }, "n_cod_forma_pagto");
    recusa(vendaFormaPagtoPrazoResposta, { success: true, statuscode: 200, msgerro: "", data: { prazo: 30, qtde_parcelas: 3 } }, "data.data_hoje");
  });
});

describe("POST /venda/formapagto/credito/verificar", () => {
  const req = {
    str_codigocliente: "1-0001", n_cod_forma_pagto: 4, valor_validar: 300, credito_abreviado: false,
    n_controlecaixa: 345, n_codigocupom: 12, n_controleorcamento: 0, n_codigoorcamento: 0,
    qtdade_parcelas_forma_pagto: 3, valor_total_compra: 300,
    foi_digitado_senha_liberacao_credito: false, foi_digitado_senha_liberacao_credito_fp: false,
  };
  it("aceita o corpo do ParcelamentoDialog.tsx:632 e a resposta", () => {
    aceita(vendaFormaPagtoCreditoVerificarRequisicao, req);
    aceita(vendaFormaPagtoCreditoVerificarResposta, {
      success: true, statuscode: 200, msgerro: "",
      data: { autorizado: false, precisa_confirmacao: true, codigo_credito: 2, mensagem: "Limite excedido\nSaldo: 100", mensagens_detalhe: ["Limite: 200"] },
    });
  });
  it("recusa sem cliente e resposta sem precisa_confirmacao", () => {
    recusa(vendaFormaPagtoCreditoVerificarRequisicao, { ...req, str_codigocliente: "" }, "str_codigocliente");
    recusa(vendaFormaPagtoCreditoVerificarResposta, {
      success: true, statuscode: 200, msgerro: "",
      data: { autorizado: true, codigo_credito: 1, mensagem: "", mensagens_detalhe: [] },
    }, "data.precisa_confirmacao");
  });
});
