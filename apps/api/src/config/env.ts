import { z } from "zod";

const esquema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL é obrigatória"),
  PORT: z.coerce.number().int().positive().default(8888),
  JWT_SECRET: z.string().min(32, "JWT_SECRET precisa de pelo menos 32 caracteres"),
  JWT_TTL_HOURS: z.coerce.number().positive().default(12),
  /** Terminal usado quando o token não traz um (o front legado não manda terminal). */
  DEFAULT_TERMINAL_ID: z.coerce.number().int().positive().default(7),
  /** Peso devolvido pela balança simulada, em kg. */
  SIMULATED_SCALE_WEIGHT: z.coerce.number().nonnegative().default(0.5),
  /**
   * Operações protegidas (estorno de item, desconto acima do teto, cancelar venda, crédito) sem
   * `id_liberacao` e sem nível do próprio operador são recusadas com 403. `false` = legado.
   */
  EXIGIR_LIBERACAO: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  CORS_ORIGINS: z
    .string()
    .default("http://localhost:3000")
    .transform((v) => v.split(",").map((s) => s.trim()).filter(Boolean)),
});

export type Env = z.infer<typeof esquema>;

let cache: Env | undefined;

/** Lê e valida o ambiente uma vez. Falha cedo, com a lista de variáveis erradas. */
export function lerEnv(fonte: NodeJS.ProcessEnv = process.env): Env {
  if (cache && fonte === process.env) return cache;
  const r = esquema.safeParse(fonte);
  if (!r.success) {
    const linhas = r.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Configuração inválida:\n${linhas}`);
  }
  if (fonte === process.env) cache = r.data;
  return r.data;
}

/** Lido a cada chamada (não usa o cache), para poder ser trocado em teste. Padrão: exige. */
export function exigirLiberacao(fonte: NodeJS.ProcessEnv = process.env): boolean {
  return fonte.EXIGIR_LIBERACAO !== "false";
}
