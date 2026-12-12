import { Body, Controller, Get, HttpCode, Post, Query } from "@nestjs/common";
import {
  vendaFormaPagtoAddRequisicao,
  vendaFormaPagtoCreditoVerificarRequisicao,
  vendaFormaPagtoDeleteRequisicao,
  vendaFormaPagtoEditRequisicao,
  vendaFormaPagtoListarRequisicao,
  vendaFormaPagtoPrazoRequisicao,
  type VendaFormaPagtoAddResposta,
  type VendaFormaPagtoCreditoVerificarResposta,
  type VendaFormaPagtoDeleteResposta,
  type VendaFormaPagtoEditResposta,
  type VendaFormaPagtoListarResposta,
  type VendaFormaPagtoPrazoResposta,
} from "@easypdv/shared";
import { Sessao } from "../../../common/auth/sessao.decorator";
import type { SessaoDoOperador } from "../../../common/auth/token.service";
import { validar } from "../../../common/http/validar";
import { naFamilia } from "../../venda/http/envelope";
import { PagamentoService } from "../application/pagamento.service";

/** Pagamentos da venda — família C (`{ success, statuscode, msgerro }`). */
@Controller("venda/formapagto")
export class PagamentoController {
  constructor(private readonly pagamentos: PagamentoService) {}

  @Get()
  listar(@Sessao() sessao: SessaoDoOperador, @Query() query: unknown): Promise<VendaFormaPagtoListarResposta> {
    return naFamilia("C", () => this.pagamentos.listar(sessao, validar(vendaFormaPagtoListarRequisicao, query)));
  }

  @Post("add")
  @HttpCode(200)
  adicionar(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<VendaFormaPagtoAddResposta> {
    return naFamilia("C", () => this.pagamentos.adicionar(sessao, validar(vendaFormaPagtoAddRequisicao, corpo)));
  }

  @Post("delete")
  @HttpCode(200)
  excluir(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<VendaFormaPagtoDeleteResposta> {
    return naFamilia("C", () => this.pagamentos.excluir(sessao, validar(vendaFormaPagtoDeleteRequisicao, corpo)));
  }

  @Post("edit")
  @HttpCode(200)
  editar(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<VendaFormaPagtoEditResposta> {
    return naFamilia("C", () => this.pagamentos.editar(sessao, validar(vendaFormaPagtoEditRequisicao, corpo)));
  }

  @Post("prazo")
  @HttpCode(200)
  prazo(@Body() corpo: unknown): Promise<VendaFormaPagtoPrazoResposta> {
    return naFamilia("C", () => this.pagamentos.prazo(validar(vendaFormaPagtoPrazoRequisicao, corpo)));
  }

  @Post("credito/verificar")
  @HttpCode(200)
  verificarCredito(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<VendaFormaPagtoCreditoVerificarResposta> {
    return naFamilia("C", () => this.pagamentos.verificarCredito(sessao, validar(vendaFormaPagtoCreditoVerificarRequisicao, corpo)));
  }
}
