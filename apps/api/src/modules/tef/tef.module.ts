import { Module } from "@nestjs/common";
import { DbService } from "../../db/db.service";
import { IMPRESSORA, type Impressora } from "../impressao/domain/impressora";
import { ImpressaoModule } from "../impressao/impressao.module";
import { PagamentoRepository } from "../pagamento/infrastructure/pagamento.repository";
import { PagamentoModule } from "../pagamento/pagamento.module";
import { TotaisVendaService } from "../venda/application/totais-venda.service";
import { VendaService } from "../venda/application/venda.service";
import { VendaRepository } from "../venda/infrastructure/venda.repository";
import { VendaModule } from "../venda/venda.module";
import { TefService } from "./application/tef.service";
import { TefController } from "./http/tef.controller";
import { TefRepository } from "./infrastructure/tef.repository";

/** TEF do backend: /venda/tef/* e POST /tef/eventos. Reimpressão pela porta IMPRESSORA (API-3). */
@Module({
  imports: [VendaModule, PagamentoModule, ImpressaoModule],
  controllers: [TefController],
  providers: [
    { provide: TefRepository, useFactory: () => new TefRepository() },
    {
      provide: TefService,
      useFactory: (
        db: DbService,
        r: TefRepository,
        p: PagamentoRepository,
        vr: VendaRepository,
        v: VendaService,
        t: TotaisVendaService,
        i: Impressora,
      ) => new TefService(db, r, p, vr, v, t, i),
      inject: [DbService, TefRepository, PagamentoRepository, VendaRepository, VendaService, TotaisVendaService, IMPRESSORA],
    },
  ],
})
export class TefModule {}
