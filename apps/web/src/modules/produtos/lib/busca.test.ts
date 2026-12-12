import { PRODUTOS } from "@/test/fixtures-venda";
import { filtrarProdutos, interpretarBusca, produtoPorCodigo, vendidoAPeso } from "./busca";

describe("calculadora e busca de produto", () => {
  it("N*M vira quantidade (aceita vírgula e decimais)", () => {
    expect(interpretarBusca("3*4", PRODUTOS)).toEqual({ tipo: "quantidade", quantidade: 12 });
    expect(interpretarBusca("1,5 * 2", PRODUTOS)).toEqual({ tipo: "quantidade", quantidade: 3 });
    expect(interpretarBusca("0*5", PRODUTOS)).toEqual({ tipo: "nenhum" });
  });

  it("N*código adiciona o produto com quantidade N (leitor depois de digitar 3*)", () => {
    expect(interpretarBusca("3*7891000200200", PRODUTOS)).toEqual({ tipo: "produto", produto: PRODUTOS[1], quantidade: 3 });
    // Código interno curto continua sendo conta (2×1), como no legado.
    expect(interpretarBusca("2*1", PRODUTOS)).toEqual({ tipo: "quantidade", quantidade: 2 });
  });

  it("código interno, EAN ou descrição única adicionam o produto", () => {
    expect(interpretarBusca("30", PRODUTOS)).toEqual({ tipo: "produto", produto: PRODUTOS[2] });
    expect(interpretarBusca("7891000100103", PRODUTOS)).toEqual({ tipo: "produto", produto: PRODUTOS[0] });
    expect(interpretarBusca("pao de", PRODUTOS)).toEqual({ tipo: "produto", produto: PRODUTOS[1] });
    expect(interpretarBusca("queijo", PRODUTOS)).toEqual({ tipo: "nenhum" }); // dois resultados: só filtra
    expect(interpretarBusca("  ", PRODUTOS)).toEqual({ tipo: "nenhum" });
  });

  it("filtro por descrição sem acento, código e EAN", () => {
    expect(filtrarProdutos(PRODUTOS, "QUEIJO").map((p) => p.codigoProduto)).toEqual([2, 30]);
    expect(filtrarProdutos(PRODUTOS, "café").map((p) => p.codigoProduto)).toEqual([1]);
    expect(filtrarProdutos(PRODUTOS, "2*3")).toHaveLength(3);
    expect(produtoPorCodigo(PRODUTOS, "99")).toBeUndefined();
    expect(vendidoAPeso("kg")).toBe(true);
    expect(vendidoAPeso("UN")).toBe(false);
  });
});
