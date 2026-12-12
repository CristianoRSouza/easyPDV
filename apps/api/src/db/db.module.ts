import { Global, Module } from "@nestjs/common";
import { Pool, types } from "pg";
import { lerEnv } from "../config/env";
import { DbService } from "./db.service";

// numeric/bigint chegam como string no `pg`; valores do PDV cabem em double sem perda prática
// (dinheiro é numeric(14,2) e quantidade numeric(14,3)). Converte na borda, uma vez.
types.setTypeParser(types.builtins.NUMERIC, (v) => (v === null ? null : Number(v)));
types.setTypeParser(types.builtins.INT8, (v) => (v === null ? null : Number(v)));

@Global()
@Module({
  providers: [
    {
      provide: DbService,
      useFactory: () => {
        const env = lerEnv();
        const pool = new Pool({
          connectionString: env.DATABASE_URL,
          max: 10,
          options: "-c search_path=pdv,public -c statement_timeout=30000 -c timezone=America/Sao_Paulo",
        });
        return new DbService(pool);
      },
    },
  ],
  exports: [DbService],
})
export class DbModule {}
