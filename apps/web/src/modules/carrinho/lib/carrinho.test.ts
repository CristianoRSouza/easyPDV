import { itemVenda, totais } from "@/test/fixtures-venda";
import { mapItemVenda } from "@/modules/venda/lib/mapeamentos";
import { CARRINHO_VAZIO, calcularTotaisExibidos, itemAtivoDoProduto, reduzirCarrinho, temItensAtivos } from "./carrinho";

const cafe = mapItemVenda(itemVenda(1, 1, "Café", 2, 5.5));
const pao = mapItemVenda(itemVenda(2, 2, "Pão", 1, 4.5));

describe("reduzirCarrinho", () => {
  it("insere itens em ordem decrescente de n_itemproduto e aplica totais com success", () => {
    let e = reduzirCarrinho(CARRINHO_VAZIO, { tipo: "aplicarItem", item: cafe, totais: totais(11) });
    e = reduzirCarrinho(e, { tipo: "aplicarItem", item: pao, totais: totais(15.5) });
    expect(e.itens.map((i) => i.n_itemproduto)).toEqual([2, 1]);
    expect(e.totais?.total_liquido).toBe(15.5);
  });

  it("substitui o item pelo n_itemproduto e ignora totais sem success", () => {
    let e = reduzirCarrinho(CARRINHO_VAZIO, { tipo: "aplicarItem", item: cafe, totais: totais(11) });
    e = reduzirCarrinho(e, { tipo: "aplicarItem", item: { ...cafe, quantidade: 3 }, totais: { ...totais(99), success: false } });
    expect(e.itens).toHaveLength(1);
    expect(e.itens[0]?.quantidade).toBe(3);
    expect(e.totais?.total_liquido).toBe(11);
  });

  it("estorno marca o item, mantém a quantidade e o tira dos itens ativos", () => {
    let e = reduzirCarrinho(CARRINHO_VAZIO, { tipo: "substituir", itens: [cafe, pao] });
    e = reduzirCarrinho(e, { tipo: "estornarItem", n_itemproduto: 1, totais: totais(4.5) });
    expect(e.itens.find((i) => i.n_itemproduto === 1)).toMatchObject({ estornado: true, quantidade: 2 });
    expect(itemAtivoDoProduto(e.itens, 1)).toBeUndefined();
    expect(itemAtivoDoProduto(e.itens, 2)?.n_itemproduto).toBe(2);
    expect(temItensAtivos(e.itens)).toBe(true);
  });

  it("rateio do desconto só troca os valores dos itens que vieram", () => {
    let e = reduzirCarrinho(CARRINHO_VAZIO, { tipo: "substituir", itens: [cafe, pao] });
    e = reduzirCarrinho(e, {
      tipo: "aplicarRateio",
      itens: [{ n_itemproduto: 1, desconto: 1.1, total_item_liquido: 9.9 }],
      totais: totais(15.5, 14.4, { desc_acre_porc_prod: -10, desc_acre_dinh_prod: -1.1 }),
    });
    expect(e.itens.find((i) => i.n_itemproduto === 1)).toMatchObject({ desconto: 1.1, total_item_liquido: 9.9 });
    expect(e.itens.find((i) => i.n_itemproduto === 2)?.total_item_liquido).toBe(4.5);
    expect(reduzirCarrinho(e, { tipo: "limpar" })).toBe(CARRINHO_VAZIO);
  });
});

describe("calcularTotaisExibidos", () => {
  it("usa os totais do backend, inclusive total zero (o legado caía no cálculo local com ||)", () => {
    const e = reduzirCarrinho(CARRINHO_VAZIO, { tipo: "substituir", itens: [cafe], totais: totais(11, 0, { desc_acre_dinh_prod: -11 }) });
    expect(calcularTotaisExibidos(e)).toMatchObject({ subtotal: 11, total: 0, ajuste: -11 });
  });

  it("sem totais do backend soma só os itens ativos", () => {
    const e = reduzirCarrinho(CARRINHO_VAZIO, { tipo: "substituir", itens: [cafe, { ...pao, estornado: true }] });
    expect(calcularTotaisExibidos(e)).toEqual({ subtotal: 11, total: 11, ajuste: 0, percentual: "", qtdItens: 1, qtdMercadorias: 2 });
  });

  it("monta o rótulo do percentual e soma o ajuste de produtos e serviços", () => {
    const e = reduzirCarrinho(CARRINHO_VAZIO, {
      tipo: "substituir",
      itens: [cafe],
      totais: totais(100, 112, { desc_acre_porc_prod: 10, desc_acre_dinh_prod: 10, desc_acre_porc_serv: 2, desc_acre_dinh_serv: 2 }),
    });
    expect(calcularTotaisExibidos(e)).toMatchObject({ ajuste: 12, percentual: " (10%) (2% serv)" });
  });
});
