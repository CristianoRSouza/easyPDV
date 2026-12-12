import { Module } from "@nestjs/common";
import { ImpressaoService } from "./application/impressao.service";
import { IMPRESSORA, type Impressora } from "./domain/impressora";
import { ImpressaoController } from "./http/impressao.controller";
import { ImpressoraSimulada } from "./infrastructure/impressora-simulada";

// Porta IMPRESSORA (contrato em docs/api-convencoes.md): adaptador simulado que grava em
// apps/api/var/impressoes. Usada pelo /nfce/imprimir e pelo /venda/tef/reimprimir-comprovante.
@Module({
  controllers: [ImpressaoController],
  providers: [
    { provide: IMPRESSORA, useFactory: (): Impressora => new ImpressoraSimulada() },
    { provide: ImpressaoService, useFactory: (i: Impressora) => new ImpressaoService(i), inject: [IMPRESSORA] },
  ],
  exports: [IMPRESSORA],
})
export class ImpressaoModule {}
