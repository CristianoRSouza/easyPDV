import { describe, expect, it } from "vitest";
import { ROTAS, ROTAS_AGENTE_TEF, montarCaminho } from "./rotas";

describe("ROTAS", () => {
  const todas = Object.entries(ROTAS);

  it("cobre as 55 rotas do inventário + 2 novas da V2", () => {
    expect(todas).toHaveLength(57);
    expect(todas.filter(([, r]) => "nova" in r && r.nova).map(([n]) => n).sort()).toEqual(["tefEventos", "vendaFinalizar"]);
    expect(Object.keys(ROTAS_AGENTE_TEF)).toHaveLength(9);
  });

  it("não repete método + caminho", () => {
    const chaves = todas.map(([, r]) => `${r.metodo} ${r.caminho}`);
    expect(new Set(chaves).size).toBe(chaves.length);
  });

  it("toda rota tem esquema de resposta; POST/PUT têm requisição (exceto sem corpo)", () => {
    for (const [nome, r] of todas) {
      expect(r.resposta, nome).toBeDefined();
      if (r.metodo !== "GET") expect("requisicao" in r && r.requisicao, nome).toBeTruthy();
    }
  });

  it("só /status e /auth/* são públicas", () => {
    const publicas = todas.filter(([, r]) => "publica" in r && r.publica).map(([, r]) => r.caminho).sort();
    expect(publicas).toEqual(["/auth/login", "/auth/usuario/:codigo", "/status"]);
  });

  it("caminhos com :param declaram params", () => {
    for (const [nome, r] of [...todas, ...Object.entries(ROTAS_AGENTE_TEF)]) {
      if (r.caminho.includes(":")) expect("params" in r && r.params, nome).toBeTruthy();
    }
  });
});

describe("montarCaminho", () => {
  it("substitui e codifica parâmetros", () => {
    expect(montarCaminho(ROTAS.authUsuario.caminho, { codigo: 12 })).toBe("/auth/usuario/12");
    expect(montarCaminho(ROTAS_AGENTE_TEF.confirmacao.caminho, { nsu: "00 1" })).toBe("/charge/confirmation/00%201");
  });
  it("lança se faltar parâmetro", () => {
    expect(() => montarCaminho(ROTAS.authUsuario.caminho)).toThrow("codigo");
  });
});
