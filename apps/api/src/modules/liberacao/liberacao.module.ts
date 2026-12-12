import { Module } from "@nestjs/common";
import { DbService } from "../../db/db.service";
import { AuthModule } from "../auth/auth.module";
import { OperadorRepositorio } from "../auth/infrastructure/operador.repositorio";
import { LojaModule } from "../loja/loja.module";
import { TerminalRepositorio } from "../loja/infrastructure/terminal.repositorio";
import { LiberacaoService } from "./application/liberacao.service";
import { LiberacaoController } from "./http/liberacao.controller";
import { LiberacaoRepositorio } from "./infrastructure/liberacao.repositorio";

@Module({
  imports: [AuthModule, LojaModule],
  controllers: [LiberacaoController],
  providers: [
    { provide: LiberacaoRepositorio, useFactory: (db: DbService) => new LiberacaoRepositorio(db), inject: [DbService] },
    {
      provide: LiberacaoService,
      useFactory: (db: DbService, l: LiberacaoRepositorio, o: OperadorRepositorio, t: TerminalRepositorio) => new LiberacaoService(db, l, o, t),
      inject: [DbService, LiberacaoRepositorio, OperadorRepositorio, TerminalRepositorio],
    },
  ],
  exports: [LiberacaoService],
})
export class LiberacaoModule {}
