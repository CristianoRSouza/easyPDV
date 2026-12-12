import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  operadorPedirSenhaErro,
  operadorPedirSenhaResposta,
  operadorUltimoAcessoResposta,
  operadorValidarSenhaErro,
  operadorValidarSenhaResposta,
} from "@easypdv/shared";
import { ErroDoPdv } from "../../common/erro-do-pdv";
import { dbDeTeste, sessaoDeTeste } from "../../test/db-de-teste";
import { garantirOperador, garantirTerminal, limparTerminal } from "../loja/dados-de-teste";
import { LiberacaoService } from "./application/liberacao.service";
import {
  avaliarAutorizador,
  exigeSegundaEtapa,
  MSG_LIB,
  precisaRevalidarAcesso,
  recusaDaSegundaEtapa,
  recusaDoUso,
  type Liberacao,
} from "./domain/liberacao";
import { LiberacaoController } from "./http/liberacao.controller";

const lib = (x: Partial<Liberacao> = {}): Liberacao => ({
  id: 1,
  stage: 1,
  first_stage_authorization_id: null,
  operation_code: 26,
  double_release: false,
  terminal_code: 7,
  sale_id: null,
  authorized_by_operator_id: 10,
  authorizer_skips_double: false,
  used_at: null,
  has_second_stage: false,
  ...x,
});

describe("liberação — domínio", () => {
  it("revalida o acesso sem registro ou depois do limite", () => {
    const agora = new Date("2026-12-10T12:00:00Z");
    expect(precisaRevalidarAcesso(null, agora)).toBe(true);
    expect(precisaRevalidarAcesso(new Date("2026-12-10T11:30:00Z"), agora)).toBe(false);
    expect(precisaRevalidarAcesso(new Date("2026-12-10T10:30:00Z"), agora)).toBe(true);
  });

  it("dupla liberação dispensada pelo autorizador com skip", () => {
    expect(exigeSegundaEtapa(true, false)).toBe(true);
    expect(exigeSegundaEtapa(true, true)).toBe(false);
    expect(exigeSegundaEtapa(false, false)).toBe(false);
  });

  it("avaliarAutorizador: existe → ativo → senha → rank", () => {
    expect(avaliarAutorizador(null, true, 50)).toEqual({ autorizado: false, mensagem: MSG_LIB.operadorNaoEncontrado });
    expect(avaliarAutorizador({ is_active: false, access_level_rank: 90 }, true, 50)).toEqual({ autorizado: false, mensagem: MSG_LIB.operadorInativo });
    expect(avaliarAutorizador({ is_active: true, access_level_rank: 90 }, false, 50)).toEqual({ autorizado: false, mensagem: MSG_LIB.senhaInvalida });
    expect(avaliarAutorizador({ is_active: true, access_level_rank: 10 }, true, 50)).toEqual({ autorizado: false, mensagem: MSG_LIB.semPermissao });
    expect(avaliarAutorizador({ is_active: true, access_level_rank: 10 }, true, null)).toEqual({ autorizado: true });
  });

  it("recusaDaSegundaEtapa", () => {
    const p = { codigoOperacao: 26, terminalCode: 7, autorizadorEtapa2Id: 11 };
    expect(recusaDaSegundaEtapa(lib(), p)).toBeNull();
    expect(recusaDaSegundaEtapa(null, p)).toBe(MSG_LIB.etapa1NaoEncontrada);
    expect(recusaDaSegundaEtapa(lib({ used_at: new Date() }), p)).toBe(MSG_LIB.etapa1NaoEncontrada);
    expect(recusaDaSegundaEtapa(lib({ has_second_stage: true }), p)).toBe(MSG_LIB.etapa1NaoEncontrada);
    expect(recusaDaSegundaEtapa(lib({ terminal_code: 8 }), p)).toBe(MSG_LIB.etapa1NaoEncontrada);
    expect(recusaDaSegundaEtapa(lib(), { ...p, autorizadorEtapa2Id: 10 })).toBe(MSG_LIB.operadoresIguais);
  });

  it("recusaDoUso", () => {
    const p = { codigoOperacao: 26, terminalCode: 7, saleId: 5 };
    expect(recusaDoUso(lib(), 1, p)).toBeNull();
    expect(recusaDoUso(null, 1, p)?.status).toBe(404);
    expect(recusaDoUso(lib({ operation_code: 30 }), 1, p)?.status).toBe(409);
    expect(recusaDoUso(lib({ terminal_code: 8 }), 1, p)?.msg).toBe(MSG_LIB.outroTerminal(1));
    expect(recusaDoUso(lib({ used_at: new Date() }), 1, p)?.msg).toBe(MSG_LIB.jaUsada(1));
    expect(recusaDoUso(lib({ double_release: true }), 1, p)?.msg).toBe(MSG_LIB.faltaEtapa2(1));
    expect(recusaDoUso(lib({ double_release: true, authorizer_skips_double: true }), 1, p)).toBeNull();
    expect(recusaDoUso(lib({ double_release: true, stage: 2, first_stage_authorization_id: 9 }), 1, p)).toBeNull();
    expect(recusaDoUso(lib({ sale_id: 6 }), 1, p)?.msg).toBe(MSG_LIB.outraVenda(1));
  });
});

describe("liberação — serviço e controller (banco de teste, terminal 120)", () => {
  const db = dbDeTeste();
  const servico = LiberacaoService.criar(db);
  const controller = new LiberacaoController(servico);
  const sessao = sessaoDeTeste(120, 1);
  let idSup1 = 0;
  let idSup2 = 0;
  let idMaria = 0;

  beforeAll(async () => {
    await garantirTerminal(db, 120);
    idSup1 = await garantirOperador(db, { code: 150, nome: "SUPERVISOR TESTE A", senha: "1500", nivel: 5 });
    idSup2 = await garantirOperador(db, { code: 151, nome: "SUPERVISOR TESTE B", senha: "1510", nivel: 5 });
    await garantirOperador(db, { code: 152, nome: "GERENTE TESTE SKIP", senha: "1520", nivel: 9, dispensaDupla: true });
    idMaria = (await db.one<{ id: number }>(`select id from pdv.operators where code = 1`))!.id;
  });
  beforeEach(() => limparTerminal(db, 120));
  afterAll(async () => {
    await limparTerminal(db, 120);
    await db.onModuleDestroy();
  });

  const falha = async (p: Promise<unknown>) => {
    try {
      await p;
    } catch (e) {
      return e as ErroDoPdv;
    }
    throw new Error("esperava erro");
  };

  it("pedirsenha 26: supervisores e acima, sem dupla", async () => {
    const r = operadorPedirSenhaResposta.parse(
      await controller.pedirSenha(sessao, { codigo_operacao: 26, observacao_senha: "Liberação de Crédito", codigo_terminal: 7, leitor_biometrico_terminal: "N" }),
    );
    expect(r.data).toMatchObject({ precisa_senha: true, codigo_nivel_acesso: 5, str_descr_nivel_acesso: "SUPERVISOR", ativaduplliberacao: "N", observacao_senha: "Liberação de Crédito" });
    const codigos = r.data.operadores.map((o) => o.n_codigooperador);
    expect(codigos).toContain(5);
    expect(codigos).toContain(150);
    expect(codigos).not.toContain(1);
    expect(codigos).not.toContain(9);
  });

  it("pedirsenha com operação inexistente = 404 família C", async () => {
    const e = await falha(controller.pedirSenha(sessao, { codigo_operacao: 9999, codigo_terminal: 7 }));
    expect(e.status).toBe(404);
    expect(operadorPedirSenhaErro.parse(e.corpo).msgerro).toBe(MSG_LIB.operacaoNaoEncontrada(9999));
  });

  it("ultimoacesso: entrada_sistema registra o acesso; sem acesso recente pede a senha do próprio operador", async () => {
    const r = operadorUltimoAcessoResposta.parse(await controller.ultimoAcesso(sessao, { codigo_terminal: 120, entrada_sistema: true }));
    expect(r.data.precisa_senha).toBe(false);
    expect(r.data.operadores).toEqual([{ n_codigooperador: 1, str_nome: "MARIA OLIVEIRA", str_codigocartao: "", str_desativar_dupla_liberacao: "N" }]);
    const daqui2h = new Date(Date.now() + 2 * 3600_000);
    expect((await servico.ultimoAcesso(sessao, { codigo_terminal: 120, entrada_sistema: false }, daqui2h)).data.precisa_senha).toBe(true);
  });

  it("validarsenha recusa com 200/autorizado:false (senha, nível)", async () => {
    const senha = operadorValidarSenhaResposta.parse(
      await controller.validarSenha(sessao, { codigo_terminal: 7, codigo_operador_digitado: 150, senha_digitada: "errada", etapa: 1 }),
    );
    expect(senha.data).toEqual({ autorizado: false, mensagem: MSG_LIB.senhaInvalida });
    const nivel = await servico.validarSenha(sessao, {
      codigo_terminal: 7, codigo_operador_digitado: 2, senha_digitada: "4321", ok_leitor_biometrico: false, etapa: 1, codigo_operacao: 26,
    });
    expect(nivel.data).toEqual({ autorizado: false, mensagem: MSG_LIB.semPermissao });
  });

  it("front legado validando a si mesmo (sem codigo_operacao) = confirmação de acesso, sem registro", async () => {
    const r = await servico.validarSenha(sessao, { codigo_terminal: 7, codigo_operador_digitado: 1, senha_digitada: "1234", ok_leitor_biometrico: false, etapa: 1 });
    expect(r.data).toMatchObject({ autorizado: true, mensagem: MSG_LIB.acessoRevalidado });
    expect(r.data.id_liberacao).toBeUndefined();
  });

  it("liberação simples (26): registra, devolve id_liberacao e é consumida uma vez só", async () => {
    // Legado: sem codigo_operacao e terminal 7 fixo — vale 26 e o terminal da sessão.
    const r = operadorValidarSenhaResposta.parse(
      await controller.validarSenha(sessao, { codigo_terminal: 7, codigo_operador_digitado: 150, senha_digitada: "1500", codigo_nivel_acesso: 5, etapa: 1 }),
    );
    expect(r.data.autorizado).toBe(true);
    const id = Number(r.data.id_liberacao);
    const reg = await db.one<{ stage: number; requested: number; authorized: number; terminal: number; op: number }>(
      `select r.stage, r.requested_by_operator_id as requested, r.authorized_by_operator_id as authorized, t.code as terminal, po.code as op
         from pdv.release_authorizations r join pdv.terminals t on t.id = r.terminal_id
         join pdv.protected_operations po on po.id = r.protected_operation_id where r.id = $1`,
      [id],
    );
    expect(reg).toEqual({ stage: 1, requested: idMaria, authorized: idSup1, terminal: 120, op: 26 });

    // Operação errada não consome.
    const outra = await falha(db.transaction((tx) => servico.registrarUso(tx, { idLiberacao: id, codigoOperacao: 30, sessao })));
    expect(outra.status).toBe(409);

    const uso = await db.transaction((tx) => servico.registrarUso(tx, { idLiberacao: id, codigoOperacao: 26, sessao }));
    expect(uso).toEqual({ authorizationId: id, releasedByOperatorId: idSup1 });
    const repetido = await falha(db.transaction((tx) => servico.registrarUso(tx, { idLiberacao: id, codigoOperacao: 26, sessao })));
    expect(repetido.status).toBe(409);
    expect(repetido.corpo).toMatchObject({ success: false, statuscode: 409, statusCode: 409, msgerro: MSG_LIB.jaUsada(id), erro: MSG_LIB.jaUsada(id) });

    const outroTerminal = await falha(db.transaction((tx) => servico.registrarUso(tx, { idLiberacao: id, codigoOperacao: 26, sessao: sessaoDeTeste(7, 1) })));
    expect(outroTerminal.status).toBe(409);
    expect((await falha(db.transaction((tx) => servico.registrarUso(tx, { idLiberacao: 999999999, codigoOperacao: 26, sessao })))).status).toBe(404);
  });

  it("registrarUso sem id_liberacao e sem nível: 403 pedindo liberação (EXIGIR_LIBERACAO=true)", async () => {
    const e = await falha(db.transaction((tx) => servico.registrarUso(tx, { codigoOperacao: 31, sessao })));
    expect(e.status).toBe(403);
    expect(e.corpo).toMatchObject({ success: false, msgerro: MSG_LIB.exigeLiberacao("ESTORNO DE ITEM") });
  });

  it("registrarUso sem id_liberacao, modo legado (EXIGIR_LIBERACAO=false): o próprio operador, nada gravado", async () => {
    const antes = process.env.EXIGIR_LIBERACAO;
    process.env.EXIGIR_LIBERACAO = "false";
    try {
      const r = await db.transaction((tx) => servico.registrarUso(tx, { codigoOperacao: 31, sessao }));
      expect(r).toEqual({ authorizationId: null, releasedByOperatorId: idMaria });
    } finally {
      process.env.EXIGIR_LIBERACAO = antes;
    }
  });

  it("dupla liberação (30): etapa 1 não basta; etapa 2 com outro operador; mesmo operador recusado", async () => {
    const e1 = await servico.validarSenha(sessao, {
      codigo_terminal: 7, codigo_operador_digitado: 150, senha_digitada: "1500", ok_leitor_biometrico: false, etapa: 1, codigo_operacao: 30,
    });
    expect(e1.data).toMatchObject({ autorizado: true, mensagem: MSG_LIB.etapa1Ok });
    const id1 = Number(e1.data.id_liberacao);
    expect((await falha(db.transaction((tx) => servico.registrarUso(tx, { idLiberacao: id1, codigoOperacao: 30, sessao })))).corpo).toMatchObject({
      msgerro: MSG_LIB.faltaEtapa2(id1),
    });

    const mesmo = await servico.validarSenha(sessao, {
      codigo_terminal: 7, codigo_operador_digitado: 150, senha_digitada: "1500", ok_leitor_biometrico: false, etapa: 2, codigo_operacao: 30, id_liberacao: String(id1),
    });
    expect(mesmo.data).toEqual({ autorizado: false, mensagem: MSG_LIB.operadoresIguais });

    // Etapa 2 sem id_liberacao (front legado): acha a etapa 1 pendente do mesmo terminal/operação/solicitante.
    const e2 = await servico.validarSenha(sessao, {
      codigo_terminal: 7, codigo_operador_digitado: 151, senha_digitada: "1510", ok_leitor_biometrico: false, etapa: 2, codigo_operacao: 30,
    });
    expect(e2.data.autorizado).toBe(true);
    const id2 = Number(e2.data.id_liberacao);
    const uso = await db.transaction((tx) => servico.registrarUso(tx, { idLiberacao: id2, codigoOperacao: 30, sessao }));
    expect(uso).toEqual({ authorizationId: id2, releasedByOperatorId: idSup2 });
    const usadas = await db.query<{ id: number }>(`select id from pdv.release_authorizations where id = any($1::bigint[]) and used_at is not null`, [[id1, id2]]);
    expect(usadas).toHaveLength(2);
  });

  it("dupla liberação dispensada por quem tem skip_double_release", async () => {
    const r = await servico.validarSenha(sessao, {
      codigo_terminal: 7, codigo_operador_digitado: 152, senha_digitada: "1520", ok_leitor_biometrico: false, etapa: 1, codigo_operacao: 30,
    });
    expect(r.data.mensagem).toBe(MSG_LIB.autorizada("GERENTE TESTE SKIP"));
    const uso = await db.transaction((tx) => servico.registrarUso(tx, { idLiberacao: Number(r.data.id_liberacao), codigoOperacao: 30, sessao }));
    expect(uso.authorizationId).toBe(Number(r.data.id_liberacao));
  });

  it("corpo inválido = 400 família C", async () => {
    const e = await falha(controller.validarSenha(sessao, { codigo_terminal: 7 }));
    expect(e.status).toBe(400);
    expect(operadorValidarSenhaErro.parse(e.corpo).statuscode).toBe(400);
  });
});
