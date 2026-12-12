import { afterAll, describe, expect, it } from "vitest";
import { lojaPdvResposta } from "@easypdv/shared";
import { dbDeTeste, sessaoDeTeste } from "../../test/db-de-teste";
import { ErroDoPdv } from "../../common/erro-do-pdv";
import { LojaService } from "./application/loja.service";
import { MSG_SEM_EMITENTE } from "./domain/emitente";
import { formatarCnpj } from "./domain/documento";
import { LojaController } from "./http/loja.controller";
import { TerminalRepositorio } from "./infrastructure/terminal.repositorio";

describe("loja", () => {
  it("formatarCnpj", () => {
    expect(formatarCnpj("11222333000181")).toBe("11.222.333/0001-81");
    expect(formatarCnpj("123")).toBe("123");
  });

  const db = dbDeTeste();
  const controller = new LojaController(new LojaService(new TerminalRepositorio(db)));
  afterAll(() => db.onModuleDestroy());

  it("GET /loja/pdv devolve a loja do terminal com cidade/UF/CEP (decisoes.md item 9)", async () => {
    const r = lojaPdvResposta.parse(await controller.lojaPdv(sessaoDeTeste(7, 1)));
    expect(r.loja).toEqual({
      codigoLoja: 1,
      razaoSocial: "LANCHONETE SABOR DA ESQUINA LTDA",
      cnpj: "11.222.333/0001-81",
      codigocidade: "3550308",
      cidade: "SAO PAULO",
      estado: "SP",
      cep: "01310100",
    });
  });

  it("dados cadastrais vêm do emitente ATIVO de public (o inativo é ignorado)", async () => {
    const r = lojaPdvResposta.parse(await controller.lojaPdv(sessaoDeTeste(7, 1)));
    expect(r.loja.cnpj).not.toBe("98.765.432/0001-10");
  });

  it("sem emitente ativo: 404 na família A com orientação em PT-BR", async () => {
    const repo = new TerminalRepositorio(db);
    repo.perfilDaLoja = async () => null;
    const e = await new LojaService(repo).lojaDoPdv(sessaoDeTeste(7, 1)).catch((x) => x);
    expect(e).toBeInstanceOf(ErroDoPdv);
    expect(e.status).toBe(404);
    expect(e.corpo).toEqual({ success: false, erro: MSG_SEM_EMITENTE });
  });

  it("terminal desconhecido cai na loja local", async () => {
    const r = lojaPdvResposta.parse(await controller.lojaPdv(sessaoDeTeste(199997, 1)));
    expect(r.loja.codigoLoja).toBe(1);
  });
});
