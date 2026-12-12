import { describe, expect, it } from "vitest";
import { balancaPesoErro, balancaPesoResposta } from "@easypdv/shared";
import { ErroDoPdv } from "../../common/erro-do-pdv";
import type { Balanca } from "./domain/balanca";
import { BalancaController } from "./http/balanca.controller";
import { BalancaSimulada } from "./infrastructure/balanca-simulada";

describe("balança", () => {
  it("adaptador simulado devolve o peso configurado, em kg, com 3 casas", async () => {
    expect(await new BalancaSimulada(1.23456).lerPeso()).toEqual({ peso: 1.235, unidade: "kg" });
  });

  it("GET /balanca/peso no formato do legado", async () => {
    const r = balancaPesoResposta.parse(await new BalancaController(new BalancaSimulada(0.5)).peso());
    expect(r).toEqual({ success: true, peso: 0.5, unidade: "kg" });
  });

  it("falha do hardware = 500 `{success:false, erro}`", async () => {
    const quebrada: Balanca = { lerPeso: () => Promise.reject(new Error("porta serial fechada")) };
    const e = await new BalancaController(quebrada).peso().then(() => null, (x: ErroDoPdv) => x);
    expect(e?.status).toBe(500);
    expect(balancaPesoErro.parse(e?.corpo).success).toBe(false);
  });
});
