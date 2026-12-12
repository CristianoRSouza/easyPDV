import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { ImpressoraSimulada, nomeSeguro, PASTA_IMPRESSOES_PADRAO } from "./impressora-simulada";

const pastas: string[] = [];
async function pastaTemp() {
  const p = await mkdtemp(join(tmpdir(), "easypdv-impressoes-"));
  pastas.push(p);
  return join(p, "var", "impressoes"); // ainda não existe: a impressora cria
}
afterAll(async () => {
  for (const p of pastas) await rm(p, { recursive: true, force: true });
});

describe("ImpressoraSimulada", () => {
  const agora = () => new Date(2026, 11, 10, 14, 30, 5, 123);

  it("cria a pasta e grava <data>-<terminal>-<titulo>.txt", async () => {
    const pasta = await pastaTemp();
    const arquivo = await new ImpressoraSimulada(pasta, agora).gravar({ titulo: "NFC-e nº 12", linhas: ["linha 1", "linha 2"], terminalCode: 301 });
    expect(arquivo).toBe(join(pasta, "2026-12-10T14-30-05-123-301-nfc-e-n-12.txt"));
    expect(await readFile(arquivo, "utf8")).toBe("linha 1\nlinha 2\n");
  });

  it("não sobrescreve impressões no mesmo milissegundo", async () => {
    const pasta = await pastaTemp();
    const imp = new ImpressoraSimulada(pasta, agora);
    await imp.imprimir({ titulo: "x", linhas: ["a"], terminalCode: 302 });
    await imp.imprimir({ titulo: "x", linhas: ["b"], terminalCode: 302 });
    expect((await readdir(pasta)).sort()).toEqual(["2026-12-10T14-30-05-123-302-x-1.txt", "2026-12-10T14-30-05-123-302-x.txt"]);
  });

  it("nome seguro e pasta padrão em apps/api/var/impressoes", () => {
    expect(nomeSeguro("Comanda Ação #10")).toBe("comanda-acao-10");
    expect(nomeSeguro("***")).toBe("impressao");
    expect(PASTA_IMPRESSOES_PADRAO.split("\\").join("/")).toMatch(/apps\/api\/var\/impressoes$/);
  });
});
