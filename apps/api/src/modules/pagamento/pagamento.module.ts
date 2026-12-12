import { Module } from "@nestjs/common";
import { DbService } from "../../db/db.service";
import { LiberacaoService } from "../liberacao/application/liberacao.service";
import { LiberacaoModule } from "../liberacao/liberacao.module";
import { TotaisVendaService } from "../venda/application/totais-venda.service";
import { VendaService } from "../venda/application/venda.service";
import { VendaRepository } from "../venda/infrastructure/venda.repository";
import { VendaModule } from "../venda/venda.module";
import { PagamentoService } from "./application/pagamento.service";
import { PagamentoController } from "./http/pagamento.controller";
import { PagamentoRepository } from "./infrastructure/pagamento.repository";

/** Pagamentos da venda: GET /venda/formapagto e /venda/formapagto/{add,delete,edit,prazo,credito/verificar}. */
@Module({
  imports: [VendaModule, LiberacaoModule],
  controllers: [PagamentoController],
  providers: [
    { provide: PagamentoRepository, useFactory: () => new PagamentoRepository() },
    {
      provide: PagamentoService,
      useFactory: (db: DbService, r: PagamentoRepository, vr: VendaRepository, v: VendaService, t: TotaisVendaService, l: LiberacaoService) =>
        new PagamentoService(db, r, vr, v, t, l),
      inject: [DbService, PagamentoRepository, VendaRepository, VendaService, TotaisVendaService, LiberacaoService],
    },
  ],
  exports: [PagamentoRepository],
})
export class PagamentoModule {}
