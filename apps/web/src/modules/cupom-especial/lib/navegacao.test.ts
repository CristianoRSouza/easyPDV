import { moverFoco } from "./navegacao";

describe("moverFoco (grade 2 colunas, 5 itens)", () => {
  it("setas respeitam os limites", () => {
    expect(moverFoco("ArrowRight", 0, 5, 2)).toBe(1);
    expect(moverFoco("ArrowRight", 4, 5, 2)).toBe(4);
    expect(moverFoco("ArrowLeft", 0, 5, 2)).toBe(0);
    expect(moverFoco("ArrowDown", 1, 5, 2)).toBe(3);
    expect(moverFoco("ArrowDown", 3, 5, 2)).toBe(4);
    expect(moverFoco("ArrowUp", 3, 5, 2)).toBe(1);
    expect(moverFoco("ArrowUp", 1, 5, 2)).toBe(0);
    expect(moverFoco("Home", 3, 5, 2)).toBe(0);
    expect(moverFoco("End", 0, 5, 2)).toBe(4);
  });

  it("outras teclas e lista vazia → null", () => {
    expect(moverFoco("Enter", 0, 5, 2)).toBeNull();
    expect(moverFoco("ArrowDown", 0, 0, 2)).toBeNull();
  });
});
