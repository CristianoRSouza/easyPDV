import { Global, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AuthGuard } from "./auth.guard";
import { TokenService } from "./token.service";

@Global()
@Module({
  providers: [{ provide: TokenService, useFactory: () => new TokenService() }, { provide: APP_GUARD, useClass: AuthGuard }],
  exports: [TokenService],
})
export class AuthCoreModule {}
