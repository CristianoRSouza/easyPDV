import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import {
  operadorPedirSenhaRequisicao,
  operadorUltimoAcessoRequisicao,
  operadorValidarSenhaRequisicao,
  type OperadorPedirSenhaResposta,
  type OperadorUltimoAcessoResposta,
  type OperadorValidarSenhaResposta,
} from "@easypdv/shared";
import { Sessao } from "../../../common/auth/sessao.decorator";
import type { SessaoDoOperador } from "../../../common/auth/token.service";
import { naFamilia, validarNaFamilia } from "../../catalogo/http/familia";
import { LiberacaoService } from "../application/liberacao.service";

/** Senha de liberação (família C). */
@Controller("operador")
export class LiberacaoController {
  constructor(private readonly liberacao: LiberacaoService) {}

  @Post("ultimoacesso")
  @HttpCode(200)
  ultimoAcesso(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<OperadorUltimoAcessoResposta> {
    return naFamilia("C", () => this.liberacao.ultimoAcesso(sessao, validarNaFamilia("C", operadorUltimoAcessoRequisicao, corpo)));
  }

  @Post("pedirsenha")
  @HttpCode(200)
  pedirSenha(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<OperadorPedirSenhaResposta> {
    return naFamilia("C", () => this.liberacao.pedirSenha(sessao, validarNaFamilia("C", operadorPedirSenhaRequisicao, corpo)));
  }

  @Post("validarsenha")
  @HttpCode(200)
  validarSenha(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<OperadorValidarSenhaResposta> {
    return naFamilia("C", () => this.liberacao.validarSenha(sessao, validarNaFamilia("C", operadorValidarSenhaRequisicao, corpo)));
  }
}
