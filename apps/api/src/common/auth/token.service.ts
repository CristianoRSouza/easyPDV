import { Injectable } from "@nestjs/common";
import { jwtVerify, SignJWT } from "jose";
import { lerEnv } from "../../config/env";

/** O que o token carrega: quem está operando e em qual terminal/loja. */
export interface SessaoDoOperador {
  operatorId: number;
  operatorName: string;
  terminalId: number | null;
  storeId: number | null;
}

@Injectable()
export class TokenService {
  private readonly chave: Uint8Array;
  private readonly horas: number;

  constructor(segredo = lerEnv().JWT_SECRET, horas = lerEnv().JWT_TTL_HOURS) {
    this.chave = new TextEncoder().encode(segredo);
    this.horas = horas;
  }

  async emitir(s: SessaoDoOperador): Promise<string> {
    return new SignJWT({ nm: s.operatorName, tm: s.terminalId, st: s.storeId })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(String(s.operatorId))
      .setIssuedAt()
      .setExpirationTime(`${this.horas}h`)
      .sign(this.chave);
  }

  /** Devolve a sessão ou `null` se o token for inválido/expirado. */
  async validar(token: string): Promise<SessaoDoOperador | null> {
    try {
      const { payload } = await jwtVerify(token, this.chave, { algorithms: ["HS256"] });
      const id = Number(payload.sub);
      if (!Number.isInteger(id)) return null;
      return {
        operatorId: id,
        operatorName: String(payload.nm ?? ""),
        terminalId: typeof payload.tm === "number" ? payload.tm : null,
        storeId: typeof payload.st === "number" ? payload.st : null,
      };
    } catch {
      return null;
    }
  }
}
