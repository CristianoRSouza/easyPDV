import { Logger } from "@nestjs/common";
import type { Balanca } from "../domain/balanca";

/**
 * Adaptador simulado da porta `Balanca`: devolve o peso fixo de `SIMULATED_SCALE_WEIGHT` (kg).
 * O Delphi devolvia `Random*10`; um valor fixo torna o teste reproduzível.
 */
export class BalancaSimulada implements Balanca {
  private readonly log = new Logger("BalancaSimulada");

  constructor(private readonly pesoKg: number) {}

  async lerPeso(): Promise<{ peso: number; unidade: "kg" }> {
    const peso = Math.round(this.pesoKg * 1000) / 1000;
    this.log.debug(`Peso simulado lido: ${peso} kg`);
    return { peso, unidade: "kg" };
  }
}
