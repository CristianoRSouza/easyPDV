import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { ROTA_PUBLICA } from "./publico.decorator";
import { SessaoDoOperador, TokenService } from "./token.service";

export type RequestComSessao = Request & { sessao?: SessaoDoOperador };

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const publica = this.reflector.getAllAndOverride<boolean>(ROTA_PUBLICA, [ctx.getHandler(), ctx.getClass()]);
    if (publica) return true;
    const req = ctx.switchToHttp().getRequest<RequestComSessao>();
    const cabecalho = req.headers.authorization ?? "";
    const token = cabecalho.startsWith("Bearer ") ? cabecalho.slice(7).trim() : "";
    const sessao = token ? await this.tokens.validar(token) : null;
    // 401 faz o front limpar o localStorage e voltar ao login (mesmo comportamento do Delphi).
    if (!sessao) throw new UnauthorizedException({ success: false, statusCode: 401, msgErro: "Sessão expirada. Faça login novamente." });
    req.sessao = sessao;
    return true;
  }
}
