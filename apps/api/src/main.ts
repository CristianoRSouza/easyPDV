import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NextFunction, Request, Response } from "express";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { ErroFilter } from "./common/filters/erro.filter";
import { lerEnv } from "./config/env";

async function iniciar() {
  try {
    process.loadEnvFile(".env");
  } catch {
    /* sem .env: usa as variáveis do processo */
  }
  const env = lerEnv();
  const app = await NestFactory.create(AppModule, { bodyParser: true });
  app.use(helmet({ hsts: false }));
  app.enableCors({ origin: env.CORS_ORIGINS, methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"], allowedHeaders: ["Content-Type", "Authorization"] });
  app.setGlobalPrefix("api");
  app.useGlobalFilters(new ErroFilter());
  await app.init();
  // O Nest 12 só trata 404 dentro do prefixo; fora dele cai aqui.
  app.use((_req: Request, res: Response, _next: NextFunction) => {
    res.status(404).json({ success: false, statusCode: 404, msgErro: "Rota não encontrada.", erro: "Rota não encontrada." });
  });
  await app.listen(env.PORT);
  console.log(`API do PDV em http://localhost:${env.PORT}/api`);
}

void iniciar();
