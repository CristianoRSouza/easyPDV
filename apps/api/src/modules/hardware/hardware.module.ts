import { Module } from "@nestjs/common";
import { lerEnv } from "../../config/env";
import { BALANCA } from "./domain/balanca";
import { BalancaController } from "./http/balanca.controller";
import { BalancaSimulada } from "./infrastructure/balanca-simulada";

@Module({
  controllers: [BalancaController],
  providers: [{ provide: BALANCA, useFactory: () => new BalancaSimulada(lerEnv().SIMULATED_SCALE_WEIGHT) }],
  exports: [BALANCA],
})
export class HardwareModule {}
