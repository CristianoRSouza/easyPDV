import { Module } from "@nestjs/common";
import { DbService } from "../../db/db.service";
import { ClienteService } from "./application/cliente.service";
import { ClienteController } from "./http/cliente.controller";
import { ClienteRepositorio } from "./infrastructure/cliente.repositorio";

@Module({
  controllers: [ClienteController],
  providers: [
    { provide: ClienteRepositorio, useFactory: (db: DbService) => new ClienteRepositorio(db), inject: [DbService] },
    { provide: ClienteService, useFactory: (r: ClienteRepositorio) => new ClienteService(r), inject: [ClienteRepositorio] },
  ],
})
export class ClienteModule {}
