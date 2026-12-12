import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { RequestComSessao } from "./auth.guard";

/** Injeta a sessão do operador já validada pelo AuthGuard. */
export const Sessao = createParamDecorator((_: unknown, ctx: ExecutionContext) => {
  return ctx.switchToHttp().getRequest<RequestComSessao>().sessao!;
});
