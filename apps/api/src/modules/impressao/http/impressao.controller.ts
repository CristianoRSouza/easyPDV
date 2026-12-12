import { Body, Controller, HttpCode, Inject, Logger, Post } from "@nestjs/common";
import { impressaoCupomRequisicao, type ImpressaoCupomResposta } from "@easypdv/shared";
import { codigoDoTerminal } from "../../../common/auth/terminal";
import { Sessao } from "../../../common/auth/sessao.decorator";
import type { SessaoDoOperador } from "../../../common/auth/token.service";
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import { validar } from "../../../common/http/validar";
import { ImpressaoService } from "../application/impressao.service";

/** Família A: erro `{ success:false, erro }`. */
function erroA(e: unknown): never {
  if (e instanceof ErroDoPdv) throw new ErroDoPdv(e.message, e.status, { success: false, erro: e.message });
  new Logger("ImpressaoController").error(e instanceof Error ? (e.stack ?? e.message) : String(e));
  throw new ErroDoPdv("Erro ao imprimir o cupom.", 500, { success: false, erro: "Erro ao imprimir o cupom." });
}

@Controller("impressao")
export class ImpressaoController {
  constructor(@Inject(ImpressaoService) private readonly impressao: ImpressaoService) {}

  @Post("cupom")
  @HttpCode(200)
  async cupom(@Body() corpo: unknown, @Sessao() sessao: SessaoDoOperador): Promise<ImpressaoCupomResposta> {
    try {
      const req = validar(impressaoCupomRequisicao, corpo);
      return await this.impressao.imprimirCupom(req, codigoDoTerminal(sessao));
    } catch (e) {
      erroA(e);
    }
  }
}
