import { describe, expect, it } from "vitest";
import { aceita, recusa, sem } from "./_teste-util";
import {
  operadorPedirSenhaRequisicao,
  operadorPedirSenhaResposta,
  operadorUltimoAcessoErro,
  operadorUltimoAcessoRequisicao,
  operadorUltimoAcessoResposta,
  operadorValidarSenhaErro,
  operadorValidarSenhaRequisicao,
  operadorValidarSenhaResposta,
} from "./liberacao";

const respostaPedido = {
  success: true, statuscode: 200, msgerro: "",
  data: {
    precisa_senha: true, tipo_senha: 1, mensagem: "Informe a senha do supervisor", observacao_senha: "Liberação de Crédito",
    codigo_nivel_acesso: 5, str_descr_nivel_acesso: "SUPERVISOR", ativaduplliberacao: "S",
    operadores: [{ n_codigooperador: 2, str_nome: "SUPERVISOR", str_codigocartao: "", str_desativar_dupla_liberacao: "N" }],
  },
};

describe("POST /operador/ultimoacesso", () => {
  it("aceita o corpo do ParcelamentoDialog.tsx:713 e a resposta", () => {
    aceita(operadorUltimoAcessoRequisicao, { codigo_terminal: 7, entrada_sistema: false });
    aceita(operadorUltimoAcessoResposta, respostaPedido);
    aceita(operadorUltimoAcessoErro, { success: false, statuscode: 500, msgerro: "falha" });
  });
  it("recusa sem terminal e resposta sem operadores", () => {
    recusa(operadorUltimoAcessoRequisicao, { entrada_sistema: false }, "codigo_terminal");
    recusa(operadorUltimoAcessoResposta, { ...respostaPedido, data: sem(respostaPedido.data, "operadores") }, "data.operadores");
  });
});

describe("POST /operador/pedirsenha", () => {
  it("aceita a operação 26 (ParcelamentoDialog.tsx:753)", () => {
    aceita(operadorPedirSenhaRequisicao, {
      codigo_operacao: 26, observacao_senha: "Liberação de Crédito", codigo_terminal: 7, leitor_biometrico_terminal: "N",
    });
    aceita(operadorPedirSenhaResposta, respostaPedido);
  });
  it("recusa sem codigo_operacao", () => {
    recusa(operadorPedirSenhaRequisicao, { codigo_terminal: 7 }, "codigo_operacao");
  });
});

describe("POST /operador/validarsenha", () => {
  const req = {
    codigo_terminal: 7, codigo_operador_digitado: 2, senha_digitada: "1234", codigo_nivel_acesso: 5,
    ok_leitor_biometrico: false, etapa: 1,
  };
  it("aceita o corpo do SenhaLiberacaoDialog.tsx:198 (terminal 7 fixo) e a resposta com id_liberacao", () => {
    aceita(operadorValidarSenhaRequisicao, req);
    aceita(operadorValidarSenhaResposta, {
      success: true, statuscode: 200, msgerro: "",
      data: { autorizado: true, cod_operador_autorizador: 2, nome_operador_autorizador: "SUPERVISOR", mensagem: "Liberado", id_liberacao: "lib-1" },
    });
    aceita(operadorValidarSenhaErro, { success: false, statuscode: 400, msgerro: "Senha inválida" });
  });
  it("aceita etapa ausente (opcional no delphiApi) e etapa 2 com o id da etapa 1", () => {
    expect(aceita(operadorValidarSenhaRequisicao, sem(req, "etapa")).etapa).toBe(1);
    aceita(operadorValidarSenhaRequisicao, { ...req, etapa: 2, id_liberacao: "lib-1", codigo_operacao: 26 });
  });
  it("recusa senha vazia, etapa 3 e resposta sem autorizado", () => {
    recusa(operadorValidarSenhaRequisicao, { ...req, senha_digitada: "" }, "senha_digitada");
    recusa(operadorValidarSenhaRequisicao, { ...req, etapa: 3 }, "etapa");
    recusa(operadorValidarSenhaResposta, { success: true, statuscode: 200, msgerro: "", data: { mensagem: "" } }, "data.autorizado");
  });
});
