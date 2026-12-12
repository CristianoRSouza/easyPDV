import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from "@nestjs/common";
import type { Response } from "express";
import { ErroDoPdv } from "../erro-do-pdv";

@Catch()
export class ErroFilter implements ExceptionFilter {
  private readonly log = new Logger("Erro");

  catch(erro: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (erro instanceof ErroDoPdv) {
      res.status(erro.status).json(erro.corpo);
      return;
    }
    if (erro instanceof HttpException) {
      const status = erro.getStatus();
      const corpo = erro.getResponse();
      const msg = typeof corpo === "string" ? corpo : ((corpo as { msgErro?: string; message?: unknown }).msgErro ?? erro.message);
      res.status(status).json(
        typeof corpo === "object" && corpo && "success" in corpo
          ? corpo
          : { success: false, statusCode: status, msgErro: msg, erro: msg },
      );
      return;
    }
    this.log.error(erro instanceof Error ? (erro.stack ?? erro.message) : String(erro));
    res.status(500).json({ success: false, statusCode: 500, msgErro: "Erro interno no servidor do PDV.", erro: "Erro interno no servidor do PDV." });
  }
}
