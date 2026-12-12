import { Controller, Get } from "@nestjs/common";
import { Publico } from "../common/auth/publico.decorator";
import { DbService } from "../db/db.service";

@Controller()
export class HealthController {
  constructor(private readonly db: DbService) {}

  /** Mesmo contrato do Delphi: o front só olha `status === "online"`. */
  @Publico()
  @Get("status")
  status() {
    return { status: "online" };
  }

  @Publico()
  @Get("health/db")
  async banco() {
    const r = await this.db.one<{ ok: number }>("select 1 as ok");
    return { ok: r?.ok === 1 };
  }
}
