import { afterAll, describe, expect, it } from "vitest";
import {
  clienteConsultarErro,
  clienteConsultarResposta,
  clienteContaBancariaDeleteErro,
  clienteContaBancariaDeleteResposta,
  clienteContasBancariasResposta,
  clienteDocumentoErro,
  clienteDocumentoResposta,
  clienteTelefoneErro,
  clienteTelefoneResposta,
  type ClienteConsultarRequisicaoEntrada,
} from "@easypdv/shared";
import { ErroDoPdv } from "../../common/erro-do-pdv";
import { dbDeTeste } from "../../test/db-de-teste";
import { ClienteService } from "./application/cliente.service";
import { dataBr, filtrosDaConsulta, letraStatusCredito, padraoContem } from "./domain/cliente";
import { ClienteController } from "./http/cliente.controller";
import { ClienteRepositorio } from "./infrastructure/cliente.repositorio";
import { clienteConsultarRequisicao } from "@easypdv/shared";

const consulta = (x: ClienteConsultarRequisicaoEntrada) => clienteConsultarRequisicao.parse(x);

describe("cliente — domínio", () => {
  it("traduções do legado", () => {
    expect(letraStatusCredito("released")).toBe("L");
    expect(letraStatusCredito("blocked")).toBe("B");
    expect(dataBr("2021-03-10")).toBe("10/03/2021");
    expect(padraoContem("50%_x")).toBe("%50\\%\\_x%");
  });

  it("filtros: CPF com máscara vira dígitos; placa = sem resultado", () => {
    const f = filtrosDaConsulta(consulta({ cpf: "123.456.789-09" }));
    expect(f).toMatchObject({ documento: "12345678909", ativo: true, excluido: false, semResultado: false });
    expect(filtrosDaConsulta(consulta({ placa_veiculo: "ABC1D23" })).semResultado).toBe(true);
    expect(filtrosDaConsulta(consulta({ telefone: "(11) 98765-4321" })).telefone).toBe("11987654321");
  });
});

describe("cliente — serviço e controller (banco de teste)", () => {
  const db = dbDeTeste();
  const controller = new ClienteController(new ClienteService(new ClienteRepositorio(db)));
  afterAll(async () => {
    await db.query(`delete from pdv.customer_bank_accounts where account_code like 'API1-%'`);
    await db.onModuleDestroy();
  });
  const falha = (p: Promise<unknown>) => p.then(() => null, (e: ErroDoPdv) => e);

  it("documento encontrado e não encontrado (data: {})", async () => {
    const r = clienteDocumentoResposta.parse(await controller.documento({ doc: "123.456.789-09", tipo: "cpf" }));
    expect(r.data).toMatchObject({ codigo_cliente: "1-0001", nome_cliente: "JOSE CARLOS DA SILVA", tipo_docto: "CPF", documento: "12345678909" });
    const nada = clienteDocumentoResposta.parse(await controller.documento({ doc: "00000000000", tipo: "CPF" }));
    expect(nada.data).toEqual({});
    const e = await falha(controller.documento({ doc: "123", tipo: "CPF" }));
    expect(e?.status).toBe(400);
    expect(clienteDocumentoErro.parse(e?.corpo).statusCode).toBe(400);
  });

  it("telefone fixo compartilhado traz os dois clientes; não encontrado = 404 família A", async () => {
    const r = clienteTelefoneResposta.parse(await controller.telefone({ telefone: "(11) 3333-4444" }));
    const codigos = new Set(r.clientes.map((c) => c.codigoCliente));
    expect(codigos.has("1-0002")).toBe(true);
    expect(codigos.has("1-0003")).toBe(true);
    const e = await falha(controller.telefone({ telefone: "1100000000" }));
    expect(e?.status).toBe(404);
    expect(clienteTelefoneErro.parse(e?.corpo).success).toBe(false);
  });

  it("consultar por nome e por código", async () => {
    const r = clienteConsultarResposta.parse(await controller.consultar({ ativo: "S", excluido: "N", razao_social_ou_nome: "SOUZA" }));
    expect(r.data.clientes.map((c) => c.codigo_cliente).sort()).toEqual(["1-0002", "1-0003"]);
    const jose = clienteConsultarResposta.parse(await controller.consultar({ codigo_cliente: "1-0001" })).data.clientes[0];
    expect(jose).toMatchObject({ razao_nome: "JOSE CARLOS DA SILVA", fone1: "11987654321", status_credito: "L", credito: 500, ativo_inativo: "ATIVO", cliente_desde: "10/03/2021" });
    const vazio = clienteConsultarResposta.parse(await controller.consultar({ placa_veiculo: "ABC1234" }));
    expect(vazio.data.total).toBe(0);
  });

  it("consultar sem filtro = 400 com `error`", async () => {
    const e = await falha(controller.consultar({ ativo: "S", excluido: "N" }));
    expect(e?.status).toBe(400);
    expect(clienteConsultarErro.parse(e?.corpo).error).toBeTruthy();
  });

  it("contas do cliente e exclusão lógica", async () => {
    const contas = clienteContasBancariasResposta.parse(await controller.contas({ codigo_cliente: "1-0002" }));
    expect(contas.length).toBeGreaterThanOrEqual(1);
    expect(contas[0].str_comp).toMatch(/^\d{3}$/);
    expect(await controller.contas({ codigo_cliente: "9-9998" })).toEqual([]);

    const codigo = `API1-${Date.now()}`;
    await db.query(
      `insert into pdv.customer_bank_accounts (account_code, customer_id, bank_code, branch, account)
       select $1, c.id, '001', '1234', '5678' from pdv.customers c where c.code = '1-0006'`,
      [codigo],
    );
    const ok = clienteContaBancariaDeleteResposta.parse(await controller.excluirConta({ STR_CODIGOCONTA: codigo }));
    expect(ok.statuscode).toBe(200);
    const e = await falha(controller.excluirConta({ STR_CODIGOCONTA: codigo }));
    expect(e?.status).toBe(404);
    expect(clienteContaBancariaDeleteErro.parse(e?.corpo).statuscode).toBe(404);
  });
});
