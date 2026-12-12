import { Module } from "@nestjs/common";
import { TokenService } from "../../common/auth/token.service";
import { DbService } from "../../db/db.service";
import { LojaModule } from "../loja/loja.module";
import { TerminalRepositorio } from "../loja/infrastructure/terminal.repositorio";
import { AuthService } from "./application/auth.service";
import { AuthController } from "./http/auth.controller";
import { OperadorRepositorio } from "./infrastructure/operador.repositorio";

@Module({
  imports: [LojaModule],
  controllers: [AuthController],
  providers: [
    { provide: OperadorRepositorio, useFactory: (db: DbService) => new OperadorRepositorio(db), inject: [DbService] },
    {
      provide: AuthService,
      useFactory: (o: OperadorRepositorio, t: TerminalRepositorio, tk: TokenService) => new AuthService(o, t, tk),
      inject: [OperadorRepositorio, TerminalRepositorio, TokenService],
    },
  ],
  exports: [OperadorRepositorio],
})
export class AuthModule {}
