import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import {
  tefAtivarPinpadRequisicao,
  tefCancelarTransacaoRequisicao,
  tefEventosRequisicao,
  tefFinalizarTransacaoRequisicao,
  tefReimprimirComprovanteRequisicao,
  type TefAtivarPinpadResposta,
  type TefCancelarTransacaoResposta,
  type TefEventosResposta,
  type TefFinalizarTransacaoResposta,
  type TefReimprimirComprovanteResposta,
} from "@easypdv/shared";
import { Sessao } from "../../../common/auth/sessao.decorator";
import type { SessaoDoOperador } from "../../../common/auth/token.service";
import { validar } from "../../../common/http/validar";
import { naFamilia } from "../../venda/http/envelope";
import { TefService } from "../application/tef.service";

/** Rotas TEF do backend — família C. */
@Controller()
export class TefController {
  constructor(private readonly tef: TefService) {}

  @Post("venda/tef/ativar-pinpad")
  @HttpCode(200)
  ativarPinpad(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<TefAtivarPinpadResposta> {
    return naFamilia("C", () => this.tef.ativarPinpad(sessao, validar(tefAtivarPinpadRequisicao, corpo)));
  }

  @Post("venda/tef/finalizar-transacao")
  @HttpCode(200)
  finalizar(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<TefFinalizarTransacaoResposta> {
    return naFamilia("C", () => this.tef.finalizarTransacao(sessao, validar(tefFinalizarTransacaoRequisicao, corpo)));
  }

  @Post("venda/tef/cancelar-transacao")
  @HttpCode(200)
  cancelar(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<TefCancelarTransacaoResposta> {
    return naFamilia("C", () => this.tef.cancelarTransacao(sessao, validar(tefCancelarTransacaoRequisicao, corpo)));
  }

  @Post("venda/tef/reimprimir-comprovante")
  @HttpCode(200)
  reimprimir(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<TefReimprimirComprovanteResposta> {
    return naFamilia(
      "C",
      () => this.tef.reimprimir(sessao, validar(tefReimprimirComprovanteRequisicao, corpo)),
      () => ({ reimpressao_ok: false }),
    );
  }

  @Post("tef/eventos")
  @HttpCode(200)
  eventos(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<TefEventosResposta> {
    return naFamilia("C", () => this.tef.eventos(sessao, validar(tefEventosRequisicao, corpo)));
  }
}
