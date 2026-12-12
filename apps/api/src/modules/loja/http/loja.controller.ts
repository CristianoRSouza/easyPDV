import { Controller, Get } from "@nestjs/common";
import type { LojaPdvResposta } from "@easypdv/shared";
import { Sessao } from "../../../common/auth/sessao.decorator";
import type { SessaoDoOperador } from "../../../common/auth/token.service";
import { naFamilia } from "../../catalogo/http/familia";
import { LojaService } from "../application/loja.service";

@Controller("loja")
export class LojaController {
  constructor(private readonly loja: LojaService) {}

  @Get("pdv")
  lojaPdv(@Sessao() sessao: SessaoDoOperador): Promise<LojaPdvResposta> {
    return naFamilia("A", () => this.loja.lojaDoPdv(sessao));
  }
}
