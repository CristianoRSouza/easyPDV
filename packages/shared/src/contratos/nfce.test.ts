import { describe, expect, it } from "vitest";
import { aceita, recusa, sem } from "./_teste-util";
import {
  MSG_NFCE_EMITIDA,
  nfceCancelarErro,
  nfceCancelarRequisicao,
  nfceCancelarResposta,
  nfceCorrigirNcmErro,
  nfceCorrigirNcmRequisicao,
  nfceCorrigirNcmResposta,
  nfceEmitirErro,
  nfceEmitirRequisicao,
  nfceEmitirResposta,
  nfceImprimirRequisicao,
  nfceImprimirResposta,
  nfceValidarNcmCadastroErro,
  nfceValidarNcmCadastroRequisicao,
  nfceValidarNcmCadastroResposta,
  nfceValidarNcmErro,
  nfceValidarNcmRequisicao,
  nfceValidarNcmResposta,
  nfceVerificarErro,
  nfceVerificarRequisicao,
  nfceVerificarResposta,
} from "./nfce";

const chave = { n_controlecaixa: 345, n_codigocupom: 12, codigo_loja: 1, codigo_terminal: 7 };

describe("POST /nfce/verificar", () => {
  it("aceita o corpo do CheckoutScreen.tsx:1481 e 'já emitida'", () => {
    aceita(nfceVerificarRequisicao, chave);
    aceita(nfceVerificarResposta, {
      success: true, statusCode: 200, msgErro: "",
      data: {
        ja_emitida: true, n_controlecaixa: 345, n_codigocupom: 12, numero_nfce: "1001",
        chave_acesso: "35250112345678000199650010000010011000010011", datahora_emissao: "2025-01-01T10:00:00",
        tempo_desde_emissao: "5 minutos", minutos_desde_emissao: 5, total_nota: 9,
      },
    });
    aceita(nfceVerificarErro, { success: false, statusCode: 403, msgErro: "Certificado Digital Vencido" });
  });
  it("recusa sem codigo_terminal e chave com 43 dígitos", () => {
    recusa(nfceVerificarRequisicao, sem(chave, "codigo_terminal"), "codigo_terminal");
    recusa(nfceVerificarResposta, {
      success: true, statusCode: 200, msgErro: "",
      data: { ja_emitida: true, n_controlecaixa: 1, n_codigocupom: 1, chave_acesso: "1".repeat(43) },
    }, "data.chave_acesso");
  });
});

describe("POST /nfce/validar-ncm", () => {
  const data = {
    n_controlecaixa: 345, n_codigocupom: 12, n_controleorcamento: 0, n_codigoorcamento: 0, tem_pendencias: true,
    total_itens_pendentes: 1,
    itens: [{ n_codigoproduto: 10, str_codigoproduto: "789", str_descricao: "COCA", str_ncm: "", n_totalitem: 5,
      n_controlecaixa: 345, n_codigocupom: 12, n_controleorcamento: 0, n_codigoorcamento: 0, n_itemproduto: 1 }],
  };
  it("aceita o corpo do CheckoutScreen.tsx:1518 e data com pendências", () => {
    aceita(nfceValidarNcmRequisicao, { ...chave, n_controleorcamento: 0, n_codigoorcamento: 0 });
    aceita(nfceValidarNcmResposta, { success: true, statusCode: 200, msgErro: "", data });
    aceita(nfceValidarNcmErro, { success: false, statusCode: 500, msgErro: "x", data: { ...data, tem_pendencias: false, itens: [], total_itens_pendentes: 0 } });
  });
  it("recusa erro sem data (o front cai no catch)", () => {
    recusa(nfceValidarNcmErro, { success: false, statusCode: 500, msgErro: "x" }, "data");
  });
});

describe("POST /nfce/validar-ncm-cadastro", () => {
  it("aceita { ncm } e normaliza a máscara", () => {
    expect(aceita(nfceValidarNcmCadastroRequisicao, { ncm: "2202.10.00" }).ncm).toBe("22021000");
    aceita(nfceValidarNcmCadastroResposta, {
      success: true, statusCode: 200,
      data: { ncm_informado: "22021000", ncm_formatado: "2202.10.00", existe_no_cadastro: true, ativo: true, mensagem: "NCM válido" },
    });
    aceita(nfceValidarNcmCadastroErro, { success: false, msg: "NCM inexistente" });
  });
  it("recusa NCM com 7 dígitos e resposta sem ativo", () => {
    recusa(nfceValidarNcmCadastroRequisicao, { ncm: "2202100" }, "ncm");
    recusa(nfceValidarNcmCadastroResposta, {
      success: true, data: { ncm_informado: "1", ncm_formatado: "1", existe_no_cadastro: false, mensagem: "" },
    }, "data.ativo");
  });
});

describe("POST /nfce/corrigir-ncm", () => {
  const item = {
    n_codigoproduto: 10, ncm: "22021000", n_controlecaixa: 345, n_codigocupom: 12, n_itemproduto: 1,
    n_controleorcamento: 0, n_codigoorcamento: 0, n_itemorcamento: 0,
  };
  it("aceita o corpo do ValidarNCMDialog.tsx:221 e a resposta", () => {
    aceita(nfceCorrigirNcmRequisicao, { itens: [item] });
    aceita(nfceCorrigirNcmResposta, { success: true, data: { itens_recebidos: 1, itens_atualizados: 1, itens_com_erro: 0 } });
    aceita(nfceCorrigirNcmErro, {
      success: false, erro: "Falha parcial",
      data: { itens_recebidos: 2, itens_atualizados: 1, itens_com_erro: 1, erros: [{ index: 1, n_codigoproduto: 11, erro: "NCM inativo" }] },
    });
  });
  it("recusa lista vazia e item sem ncm", () => {
    recusa(nfceCorrigirNcmRequisicao, { itens: [] }, "itens");
    recusa(nfceCorrigirNcmRequisicao, { itens: [sem(item, "ncm")] }, "itens.0.ncm");
  });
});

describe("POST /nfce/emitir", () => {
  const req = {
    n_controlecaixa: 345, n_codigocupom: 12, cod_terminal: 7, codigo_loja: 1, tipo_impressao: "completa", fp_cupom_especial: 0,
    email: "x@y.com", documento: "12345678909", nome_cliente: "FULANO", incluir_endereco_entrega: true, endereco: "RUA A",
    numero: "10", complemento: "", bairro: "CENTRO", cidade: "SAO PAULO", uf: "SP", cep: "01001000", cod_cidade: "3550308",
  };
  it("aceita o corpo do CheckoutScreen.tsx:1647 (cod_terminal) e a resposta exata", () => {
    aceita(nfceEmitirRequisicao, req);
    aceita(nfceEmitirResposta, {
      success: true, statusCode: 200, msgErro: "",
      data: { n_controlecaixa: 345, n_codigocupom: 12, msg: MSG_NFCE_EMITIDA, tipo_impressao: "nenhuma", numero_nfe: "1001", icms_total_nota: "1,23" },
    });
    aceita(nfceEmitirErro, { success: false, statusCode: 408, msgErro: "Timeout na emissão da NFC-e." });
  });
  it("traduz tipo_impressao 'sem' para 'nenhuma'", () => {
    expect(aceita(nfceEmitirRequisicao, { ...req, tipo_impressao: "sem" }).tipo_impressao).toBe("nenhuma");
  });
  it("recusa codigo_terminal no lugar de cod_terminal e icms_total_nota com ponto ou número", () => {
    const { cod_terminal: _, ...semCod } = req;
    recusa(nfceEmitirRequisicao, { ...semCod, codigo_terminal: 7 }, "cod_terminal");
    const data = { n_controlecaixa: 345, n_codigocupom: 12, msg: MSG_NFCE_EMITIDA };
    recusa(nfceEmitirResposta, { success: true, data: { ...data, icms_total_nota: "1.23" } }, "data.icms_total_nota");
    recusa(nfceEmitirResposta, { success: true, data: { ...data, icms_total_nota: 1.23 } }, "data.icms_total_nota");
  });
});

describe("POST /nfce/imprimir", () => {
  it("aceita o corpo do CheckoutScreen.tsx:1706 e a resposta", () => {
    aceita(nfceImprimirRequisicao, { ...chave, tipo_impressao: "nenhuma" });
    aceita(nfceImprimirResposta, { success: true, data: { n_controlecaixa: 345, n_codigocupom: 12, msg: "Impresso", tipo_impressao: "completa" } });
  });
  it("recusa tipo_impressao desconhecido", () => {
    recusa(nfceImprimirRequisicao, { ...chave, tipo_impressao: "a4" }, "tipo_impressao");
  });
});

describe("POST /nfce/cancelar", () => {
  it("aceita o corpo do CheckoutScreen.tsx:1803 e o erro com 'error'", () => {
    aceita(nfceCancelarRequisicao, { ...chave, justificativa: "Venda cancelada a pedido do cliente" });
    aceita(nfceCancelarResposta, { success: true, data: { n_controlecaixa: 345, n_codigocupom: 12, msg: "NFC-e cancelada" } });
    aceita(nfceCancelarErro, { success: false, error: "Prazo de cancelamento expirado" });
  });
  it("recusa justificativa curta e sem justificativa", () => {
    recusa(nfceCancelarRequisicao, { ...chave, justificativa: "curta" }, "justificativa");
    recusa(nfceCancelarRequisicao, chave, "justificativa");
  });
});
