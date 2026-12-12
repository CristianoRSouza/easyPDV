import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authLoginErro, authLoginResposta, authUsuarioResposta } from "@easypdv/shared";
import { TokenService } from "../../common/auth/token.service";
import { ErroDoPdv } from "../../common/erro-do-pdv";
import { dbDeTeste } from "../../test/db-de-teste";
import { garantirTerminal } from "../loja/dados-de-teste";
import { TerminalRepositorio } from "../loja/infrastructure/terminal.repositorio";
import { AuthService } from "./application/auth.service";
import { avaliarLogin, codigoDoOperador } from "./domain/login";
import { AuthController } from "./http/auth.controller";
import { OperadorRepositorio } from "./infrastructure/operador.repositorio";

describe("auth — domínio", () => {
  it("codigoDoOperador aceita só inteiro positivo", () => {
    expect(codigoDoOperador(" 12 ")).toBe(12);
    expect(codigoDoOperador("0")).toBeNull();
    expect(codigoDoOperador("abc")).toBeNull();
    expect(codigoDoOperador("1.5")).toBeNull();
  });

  it("avaliarLogin segue a ordem do legado: existe → ativo → senha", () => {
    expect(avaliarLogin(null, true).tipo).toBe("nao-encontrado");
    expect(avaliarLogin({ is_active: false }, true).tipo).toBe("inativo");
    expect(avaliarLogin({ is_active: true }, false).tipo).toBe("senha-invalida");
    expect(avaliarLogin({ is_active: true }, true).tipo).toBe("ok");
  });
});

describe("auth — serviço e controller (banco de teste)", () => {
  const db = dbDeTeste();
  const tokens = new TokenService("segredo-de-teste-com-pelo-menos-32-caracteres", 1);
  const servico = new AuthService(new OperadorRepositorio(db), new TerminalRepositorio(db), tokens, 7);
  const controller = new AuthController(servico);

  beforeAll(async () => {
    await garantirTerminal(db, 101);
    await garantirTerminal(db, 102, false);
  });
  afterAll(() => db.onModuleDestroy());

  const status = async (p: Promise<unknown>) => {
    try {
      await p;
      return null;
    } catch (e) {
      expect(e).toBeInstanceOf(ErroDoPdv);
      return { status: (e as ErroDoPdv).status, corpo: (e as ErroDoPdv).corpo };
    }
  };

  it("GET /auth/usuario devolve nome e foto", async () => {
    const r = await controller.usuario("1");
    expect(authUsuarioResposta.parse(r)).toMatchObject({ codigoOperador: 1, nomeOperador: "MARIA OLIVEIRA", foto: "" });
  });

  it("GET /auth/usuario: 404 inexistente, 403 inativo, 400 vazio (família A)", async () => {
    expect(await status(controller.usuario("777777"))).toEqual({ status: 404, corpo: { success: false, erro: "Usuário não encontrado" } });
    expect(await status(controller.usuario("9"))).toEqual({ status: 403, corpo: { success: false, erro: "Usuário inativo" } });
    expect(await status(controller.usuario(" "))).toEqual({ status: 400, corpo: { success: false, erro: "Código do usuário não informado" } });
  });

  it("POST /auth/login emite token com códigos de operador, terminal e loja", async () => {
    const r = authLoginResposta.parse(await controller.login({ codigoOperador: "1", senha: "1234", codigo_terminal: 101 }));
    expect(r.nomeOperador).toBe("MARIA OLIVEIRA");
    const sessao = await tokens.validar(r.token);
    expect(sessao).toEqual({ operatorId: 1, operatorName: "MARIA OLIVEIRA", terminalId: 101, storeId: 1 });
  });

  it("POST /auth/login sem terminal usa o DEFAULT_TERMINAL_ID", async () => {
    const r = authLoginResposta.parse(await controller.login({ codigoOperador: 1, senha: "1234" }));
    expect((await tokens.validar(r.token))?.terminalId).toBe(7);
  });

  it("senha errada = 200 com success:false (decisoes.md item 2)", async () => {
    const r = await controller.login({ codigoOperador: 1, senha: "errada" });
    expect(authLoginErro.parse(r)).toEqual({ success: false, erro: "Senha inválida" });
  });

  it("inativo 403, inexistente 404, terminal inexistente 404, terminal inativo 403", async () => {
    expect((await status(controller.login({ codigoOperador: 9, senha: "0000" })))?.status).toBe(403);
    expect((await status(controller.login({ codigoOperador: 777777, senha: "x" })))?.status).toBe(404);
    expect(await status(controller.login({ codigoOperador: 1, senha: "1234", codigo_terminal: 199999 }))).toEqual({
      status: 404,
      corpo: { success: false, erro: "Terminal não encontrado: 199999" },
    });
    expect((await status(controller.login({ codigoOperador: 1, senha: "1234", codigo_terminal: 102 })))?.status).toBe(403);
  });

  it("corpo inválido = 400 no envelope A", async () => {
    const r = await status(controller.login({ codigoOperador: 1 }));
    expect(r?.status).toBe(400);
    expect(authLoginErro.parse(r?.corpo).success).toBe(false);
  });
});
