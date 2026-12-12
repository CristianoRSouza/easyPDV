import { Body, Controller, HttpCode, Post, Put } from "@nestjs/common";
import {
  vendaAbertaRequisicao,
  vendaClienteAtualizarRequisicao,
  vendaDescontoRequisicao,
  vendaEstornarRequisicao,
  vendaFinalizarRequisicao,
  vendaItemAddRequisicao,
  vendaItemAtualizarRequisicao,
  vendaNovaRequisicao,
  type VendaAbertaResposta,
  type VendaClienteAtualizarResposta,
  type VendaDescontoResposta,
  type VendaEstornarResposta,
  type VendaFinalizarResposta,
  type VendaItemAddResposta,
  type VendaItemAtualizarResposta,
  type VendaNovaResposta,
} from "@easypdv/shared";
import { Sessao } from "../../../common/auth/sessao.decorator";
import type { SessaoDoOperador } from "../../../common/auth/token.service";
import { validar } from "../../../common/http/validar";
import { VendaService } from "../application/venda.service";
import { naFamilia } from "./envelope";

/** Rotas da venda. Só HTTP: valida com o contrato do shared e devolve o envelope legado da rota. */
@Controller("venda")
export class VendaController {
  constructor(private readonly vendas: VendaService) {}

  @Post("nova")
  @HttpCode(201)
  nova(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<VendaNovaResposta> {
    return naFamilia("A", () => this.vendas.nova(sessao, validar(vendaNovaRequisicao, corpo)));
  }

  @Post("aberta")
  @HttpCode(200)
  aberta(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<VendaAbertaResposta> {
    return naFamilia("C", () => this.vendas.aberta(sessao, validar(vendaAbertaRequisicao, corpo)));
  }

  @Post("item/add")
  @HttpCode(200)
  adicionarItem(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<VendaItemAddResposta> {
    return naFamilia("B", () => this.vendas.adicionarItem(sessao, validar(vendaItemAddRequisicao, corpo)));
  }

  @Put("item")
  @HttpCode(200)
  atualizarItem(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<VendaItemAtualizarResposta> {
    return naFamilia("B", () => this.vendas.atualizarItem(sessao, validar(vendaItemAtualizarRequisicao, corpo)));
  }

  @Put("desconto")
  @HttpCode(200)
  desconto(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<VendaDescontoResposta> {
    return naFamilia("C'", () => this.vendas.desconto(sessao, validar(vendaDescontoRequisicao, corpo)));
  }

  @Post("estornar")
  @HttpCode(200)
  estornar(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<VendaEstornarResposta> {
    return naFamilia("B", () => this.vendas.estornar(sessao, validar(vendaEstornarRequisicao, corpo)));
  }

  @Post("cliente/atualizar")
  @HttpCode(200)
  atualizarCliente(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<VendaClienteAtualizarResposta> {
    return naFamilia("B-data", () => this.vendas.atualizarCliente(sessao, validar(vendaClienteAtualizarRequisicao, corpo)));
  }

  @Post("finalizar")
  @HttpCode(200)
  finalizar(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<VendaFinalizarResposta> {
    return naFamilia("C", () => this.vendas.finalizarRota(sessao, validar(vendaFinalizarRequisicao, corpo)));
  }
}
