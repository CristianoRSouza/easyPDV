import { Module } from "@nestjs/common";
import { DbService } from "../../db/db.service";
import { AuthModule } from "../auth/auth.module";
import { OperadorRepositorio } from "../auth/infrastructure/operador.repositorio";
import { LojaModule } from "../loja/loja.module";
import { TerminalRepositorio } from "../loja/infrastructure/terminal.repositorio";
import { CatalogoService } from "./application/catalogo.service";
import { CatalogoController } from "./http/catalogo.controller";
import { CatalogoRepositorio } from "./infrastructure/catalogo.repositorio";

@Module({
  imports: [LojaModule, AuthModule],
  controllers: [CatalogoController],
  providers: [
    { provide: CatalogoRepositorio, useFactory: (db: DbService) => new CatalogoRepositorio(db), inject: [DbService] },
    {
      provide: CatalogoService,
      useFactory: (c: CatalogoRepositorio, t: TerminalRepositorio, o: OperadorRepositorio) => new CatalogoService(c, t, o),
      inject: [CatalogoRepositorio, TerminalRepositorio, OperadorRepositorio],
    },
  ],
})
export class CatalogoModule {}
