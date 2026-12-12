import { Module } from "@nestjs/common";
import { DbService } from "../../db/db.service";
import { LiberacaoService } from "../liberacao/application/liberacao.service";
import { LiberacaoModule } from "../liberacao/liberacao.module";
import { TotaisVendaService } from "./application/totais-venda.service";
import { VendaLeituraService } from "./application/venda-leitura.service";
import { VendaService } from "./application/venda.service";
import { VendaController } from "./http/venda.controller";
import { VendaRepository } from "./infrastructure/venda.repository";

/**
 * Venda (cupom) e itens. Exporta `VendaService` (finalizar — contrato com o API-3),
 * `VendaLeituraService` (obterParaFiscal) e, para os módulos de pagamento e TEF, o repositório e o
 * recálculo de totais.
 */
@Module({
  imports: [LiberacaoModule],
  controllers: [VendaController],
  providers: [
    { provide: VendaRepository, useFactory: () => new VendaRepository() },
    { provide: TotaisVendaService, useFactory: (r: VendaRepository) => new TotaisVendaService(r), inject: [VendaRepository] },
    {
      provide: VendaService,
      useFactory: (db: DbService, r: VendaRepository, t: TotaisVendaService, l: LiberacaoService) => new VendaService(db, r, t, l),
      inject: [DbService, VendaRepository, TotaisVendaService, LiberacaoService],
    },
    { provide: VendaLeituraService, useFactory: (r: VendaRepository) => new VendaLeituraService(r), inject: [VendaRepository] },
  ],
  exports: [VendaService, VendaLeituraService, VendaRepository, TotaisVendaService],
})
export class VendaModule {}
