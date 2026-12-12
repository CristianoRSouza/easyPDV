import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import {
  caixaAbrirRequisicao,
  type CaixaAberturaDadosResposta,
  type CaixaAbrirResposta,
  type CaixaStatusResposta,
} from "@easypdv/shared";
import { Sessao } from "../../../common/auth/sessao.decorator";
import type { SessaoDoOperador } from "../../../common/auth/token.service";
import { MSG_ERRO_INTERNO, naFamilia, validarNaFamilia } from "../../catalogo/http/familia";
import { CaixaService } from "../application/caixa.service";

@Controller("caixa")
export class CaixaController {
  constructor(private readonly caixa: CaixaService) {}

  @Get("status")
  status(@Sessao() sessao: SessaoDoOperador): Promise<CaixaStatusResposta> {
    return naFamilia({ corpo: { success: false, erro: MSG_ERRO_INTERNO, aberto: false } }, () => this.caixa.status(sessao));
  }

  @Get("abertura")
  dadosAbertura(@Sessao() sessao: SessaoDoOperador): Promise<CaixaAberturaDadosResposta> {
    return naFamilia("A", () => this.caixa.dadosAbertura(sessao));
  }

  @Post("abertura")
  @HttpCode(200)
  abrir(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<CaixaAbrirResposta> {
    return naFamilia("A", () => this.caixa.abrir(sessao, validarNaFamilia("A", caixaAbrirRequisicao, corpo)));
  }
}
