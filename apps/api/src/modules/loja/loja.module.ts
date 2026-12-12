import { Module } from "@nestjs/common";
import { DbService } from "../../db/db.service";
import { LojaService } from "./application/loja.service";
import { LojaController } from "./http/loja.controller";
import { TerminalRepositorio } from "./infrastructure/terminal.repositorio";

@Module({
  controllers: [LojaController],
  providers: [
    { provide: TerminalRepositorio, useFactory: (db: DbService) => new TerminalRepositorio(db), inject: [DbService] },
    { provide: LojaService, useFactory: (t: TerminalRepositorio) => new LojaService(t), inject: [TerminalRepositorio] },
  ],
  exports: [TerminalRepositorio],
})
export class LojaModule {}
