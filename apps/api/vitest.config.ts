import { defineConfig } from "vitest/config";

// Sem @nestjs/testing: o esbuild do Vitest não emite `design:paramtypes`, então os serviços são
// instanciados à mão (todas as dependências chegam pelo construtor).
export default defineConfig({
  test: { environment: "node", include: ["src/**/*.{test,spec}.ts"] },
});
