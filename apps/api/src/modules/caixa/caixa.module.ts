import { Module } from "@nestjs/common";
import { DbService } from "../../db/db.service";
import { AuthModule } from "../auth/auth.module";
import { OperadorRepositorio } from "../auth/infrastructure/operador.repositorio";
import { LojaModule } from "../loja/loja.module";
import { TerminalRepositorio } from "../loja/infrastructure/terminal.repositorio";
import { CaixaService } from "./application/caixa.service";
import { CaixaController } from "./http/caixa.controller";
import { CaixaRepositorio } from "./infrastructure/caixa.repositorio";

@Module({
  imports: [LojaModule, AuthModule],
  controllers: [CaixaController],
  providers: [
    { provide: CaixaRepositorio, useFactory: (db: DbService) => new CaixaRepositorio(db), inject: [DbService] },
    {
      provide: CaixaService,
      useFactory: (db: DbService, c: CaixaRepositorio, t: TerminalRepositorio, o: OperadorRepositorio) => new CaixaService(db, c, t, o),
      inject: [DbService, CaixaRepositorio, TerminalRepositorio, OperadorRepositorio],
    },
  ],
})
export class CaixaModule {}
