import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import {
  authLoginRequisicao,
  type AuthLoginErro,
  type AuthLoginResposta,
  type AuthUsuarioResposta,
} from "@easypdv/shared";
import { Publico } from "../../../common/auth/publico.decorator";
import { naFamilia, validarNaFamilia } from "../../catalogo/http/familia";
import { AuthService } from "../application/auth.service";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Publico()
  @Get("usuario/:codigo")
  usuario(@Param("codigo") codigo: string): Promise<AuthUsuarioResposta> {
    return naFamilia("A", () => this.auth.usuario(codigo ?? ""));
  }

  @Publico()
  @Post("login")
  @HttpCode(200)
  login(@Body() corpo: unknown): Promise<AuthLoginResposta | AuthLoginErro> {
    return naFamilia("A", () => this.auth.login(validarNaFamilia("A", authLoginRequisicao, corpo)));
  }
}
