import { Module } from "@nestjs/common";
import { DbService } from "../../db/db.service";
import { IMPRESSORA, type Impressora } from "../impressao/domain/impressora";
import { ImpressaoModule } from "../impressao/impressao.module";
import { VendaLeituraService } from "../venda/application/venda-leitura.service";
import { VendaService } from "../venda/application/venda.service";
import { VendaModule } from "../venda/venda.module";
import { NcmService } from "./application/ncm.service";
import { NfceService } from "./application/nfce.service";
import { EMISSOR_FISCAL, type EmissorFiscal } from "./domain/emissor-fiscal";
import { NfceController } from "./http/nfce.controller";
import { EmissorFiscalSimulado } from "./infrastructure/emissor-fiscal-simulado";
import { NfceRepository } from "./infrastructure/nfce.repository";

// Porta EMISSOR_FISCAL: adaptador simulado por padrão (decisoes.md, "Hardware e fiscal").
// Para o emissor real (ACBr/SEFAZ), troque só o useFactory de EMISSOR_FISCAL.
@Module({
  imports: [VendaModule, ImpressaoModule],
  controllers: [NfceController],
  providers: [
    { provide: NfceRepository, useFactory: () => new NfceRepository() },
    { provide: EMISSOR_FISCAL, useFactory: (): EmissorFiscal => new EmissorFiscalSimulado() },
    {
      provide: NfceService,
      useFactory: (db: DbService, repo: NfceRepository, emissor: EmissorFiscal, impressora: Impressora, venda: VendaService, leitura: VendaLeituraService) =>
        new NfceService(db, repo, emissor, impressora, venda, leitura),
      inject: [DbService, NfceRepository, EMISSOR_FISCAL, IMPRESSORA, VendaService, VendaLeituraService],
    },
    {
      provide: NcmService,
      useFactory: (db: DbService, repo: NfceRepository) => new NcmService(db, repo),
      inject: [DbService, NfceRepository],
    },
  ],
  exports: [EMISSOR_FISCAL],
})
export class NfceModule {}
