import { Body, Controller, Get, HttpCode, Post, Query } from "@nestjs/common";
import {
  clienteConsultarRequisicao,
  clienteContaBancariaDeleteRequisicao,
  clienteContasBancariasRequisicao,
  clienteDocumentoRequisicao,
  clienteTelefoneRequisicao,
  type ClienteConsultarResposta,
  type ClienteContaBancariaDeleteResposta,
  type ClienteContasBancariasResposta,
  type ClienteDocumentoResposta,
  type ClienteTelefoneResposta,
} from "@easypdv/shared";
import { naFamilia, validarNaFamilia } from "../../catalogo/http/familia";
import { ClienteService } from "../application/cliente.service";

/** `/cliente/*` (o `/venda/cliente/atualizar` é do módulo venda, API-2). */
@Controller("cliente")
export class ClienteController {
  constructor(private readonly clientes: ClienteService) {}

  @Get("documento")
  documento(@Query() query: unknown): Promise<ClienteDocumentoResposta> {
    return naFamilia("B", () => this.clientes.porDocumento(validarNaFamilia("B", clienteDocumentoRequisicao, query)));
  }

  @Get("telefone")
  telefone(@Query() query: unknown): Promise<ClienteTelefoneResposta> {
    return naFamilia("A", () => this.clientes.porTelefone(validarNaFamilia("A", clienteTelefoneRequisicao, query).telefone));
  }

  /** O front só lê `error` no erro. */
  @Post("consultar")
  @HttpCode(200)
  consultar(@Body() corpo: unknown): Promise<ClienteConsultarResposta> {
    return naFamilia("D-error", () => this.clientes.consultar(validarNaFamilia("D-error", clienteConsultarRequisicao, corpo)));
  }

  @Get("contasbancarias")
  contas(@Query() query: unknown): Promise<ClienteContasBancariasResposta> {
    return naFamilia("A", () => this.clientes.contas(validarNaFamilia("A", clienteContasBancariasRequisicao, query).codigo_cliente));
  }

  @Post("contabancaria/delete")
  @HttpCode(200)
  excluirConta(@Body() corpo: unknown): Promise<ClienteContaBancariaDeleteResposta> {
    return naFamilia("C", () =>
      this.clientes.excluirConta(validarNaFamilia("C", clienteContaBancariaDeleteRequisicao, corpo).STR_CODIGOCONTA),
    );
  }
}
