import { Module } from "@nestjs/common";
import { AuthCoreModule } from "./common/auth/auth-core.module";
import { DbModule } from "./db/db.module";
import { HealthController } from "./health/health.controller";
import { AuthModule } from "./modules/auth/auth.module";
import { LiberacaoModule } from "./modules/liberacao/liberacao.module";
import { LojaModule } from "./modules/loja/loja.module";
import { CaixaModule } from "./modules/caixa/caixa.module";
import { CatalogoModule } from "./modules/catalogo/catalogo.module";
import { ClienteModule } from "./modules/cliente/cliente.module";
import { HardwareModule } from "./modules/hardware/hardware.module";
import { VendaModule } from "./modules/venda/venda.module";
import { PagamentoModule } from "./modules/pagamento/pagamento.module";
import { TefModule } from "./modules/tef/tef.module";
import { NfceModule } from "./modules/nfce/nfce.module";
import { ImpressaoModule } from "./modules/impressao/impressao.module";

@Module({
  imports: [
    DbModule,
    AuthCoreModule,
    AuthModule,
    LiberacaoModule,
    LojaModule,
    CaixaModule,
    CatalogoModule,
    ClienteModule,
    HardwareModule,
    VendaModule,
    PagamentoModule,
    TefModule,
    NfceModule,
    ImpressaoModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
