import { describe, expect, it } from "vitest";
import { aceita, recusa, sem } from "./_teste-util";
import {
  authLoginErro,
  authLoginRequisicao,
  authLoginResposta,
  authUsuarioErro,
  authUsuarioParams,
  authUsuarioResposta,
} from "./auth";

describe("GET /auth/usuario/:codigo", () => {
  it("aceita o código digitado e a resposta do AuthController.pas:147", () => {
    aceita(authUsuarioParams, { codigo: "12" });
    aceita(authUsuarioResposta, { success: true, codigoOperador: 12, nomeOperador: "MARIA", foto: "" });
  });
  it("aceita o erro 404 { success:false, erro }", () => {
    aceita(authUsuarioErro, { success: false, erro: "Usuário não encontrado" });
  });
  it("recusa código vazio e resposta sem nomeOperador", () => {
    recusa(authUsuarioParams, { codigo: "  " }, "codigo");
    recusa(authUsuarioResposta, { success: true, codigoOperador: 12, foto: "" }, "nomeOperador");
  });
});

describe("POST /auth/login", () => {
  it("aceita o corpo do Login.tsx:100 e a resposta do AuthController.pas:264", () => {
    aceita(authLoginRequisicao, { codigoOperador: 12, senha: "1234" });
    aceita(authLoginResposta, { success: true, token: "a.b.c", codigoOperador: 12, nomeOperador: "MARIA" });
  });
  it("aceita codigoOperador como string e o terminal novo (decisoes.md item 10)", () => {
    const saida = aceita(authLoginRequisicao, { codigoOperador: "12", senha: "x", codigo_terminal: "3" });
    expect(saida).toEqual({ codigoOperador: 12, senha: "x", codigo_terminal: 3 });
  });
  it("aceita senha errada como 200 { success:false, erro } (decisoes.md item 2)", () => {
    aceita(authLoginErro, { success: false, erro: "Senha inválida" });
  });
  it("recusa sem senha, com senha vazia e sem token na resposta", () => {
    recusa(authLoginRequisicao, { codigoOperador: 12 }, "senha");
    recusa(authLoginRequisicao, { codigoOperador: 12, senha: "" }, "senha");
    recusa(authLoginResposta, sem({ success: true, token: "t", codigoOperador: 1, nomeOperador: "A" }, "token"), "token");
  });
});
