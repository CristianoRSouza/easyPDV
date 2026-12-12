import { Controller, Get, Inject } from "@nestjs/common";
import type { BalancaPesoResposta } from "@easypdv/shared";
import { naFamilia } from "../../catalogo/http/familia";
import { BALANCA, type Balanca } from "../domain/balanca";

@Controller("balanca")
export class BalancaController {
  constructor(@Inject(BALANCA) private readonly balanca: Balanca) {}

  /** O peso só vira toast no front legado (não alimenta a quantidade do item). */
  @Get("peso")
  peso(): Promise<BalancaPesoResposta> {
    return naFamilia("A", async () => {
      const r = await this.balanca.lerPeso();
      return { success: true as const, peso: r.peso, unidade: r.unidade };
    });
  }
}
