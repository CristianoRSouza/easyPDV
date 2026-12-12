import type { VendaAbertaResposta } from "@easypdv/shared";
import { itemVenda, totais } from "@/test/fixtures-venda";
import { fotoDoProduto, mapItemVenda, mapItemVendaAberta, vendaDaNova, vendaDaResposta } from "./mapeamentos";

describe("mapeamentos resposta → carrinho/venda", () => {
  it("item de /venda/item/add com unidade e foto do catálogo", () => {
    expect(mapItemVenda(itemVenda(3, 1, "Café", 2, 5.5), { unidade: "UN", foto: "data:x" })).toEqual({
      n_itemproduto: 3,
      n_codigoproduto: 1,
      codigo: "1",
      descricao: "Café",
      unidade: "UN",
      foto: "data:x",
      estornado: false,
      quantidade: 2,
      preco_unitario_bruto: 5.5,
      preco_unitario_liquido: 5.5,
      total_item_bruto: 11,
      total_item_liquido: 11,
      desconto: 0,
      acrescimo: 0,
    });
  });

  it("foto do produto: base64 vira data URL; sem base64 usa a URL de public (fotoUrl)", () => {
    expect(fotoDoProduto({ foto: "QUJD" })).toBe("data:image/jpeg;base64,QUJD");
    expect(fotoDoProduto({ foto: "", fotoUrl: "http://127.0.0.1:3001/p/101.jpg" })).toBe("http://127.0.0.1:3001/p/101.jpg");
    expect(fotoDoProduto({ foto: "" })).toBeUndefined();
    expect(fotoDoProduto({ foto: "", fotoUrl: "javascript:alert(1)" })).toBeUndefined();
  });

  it("item de /venda/aberta: estornado e foto base64", () => {
    const { n_controlecaixa: _a, n_codigocupom: _b, ...base } = itemVenda(1, 2, "Pão", 1, 4.5);
    const item = mapItemVendaAberta({ ...base, str_estornado: "S", foto_base64: "QUJD" });
    expect(item).toMatchObject({ estornado: true, foto: "data:image/jpeg;base64,QUJD", unidade: "UN", quantidade: 1 });
  });

  it("venda aberta e ausência de venda (decisoes.md item 3)", () => {
    const com: VendaAbertaResposta = {
      success: true,
      statuscode: 200,
      venda: {
        Success: true,
        StatusCode: 200,
        Header: { N_CodigoCupom: 12, N_ControleCaixa: 346, D_Data: "2026-12-10T10:00:00", N_CodigoOperador: 1, N_CodigoVendedor: 1, NomeVendedor: "X", STR_CodigoCliente: "9-9999", STR_Cliente: "CONSUMIDOR" },
        Itens: [],
      },
      totais: totais(0),
    };
    expect(vendaDaResposta(com)).toEqual({ n_controlecaixa: 346, n_codigocupom: 12, d_data: "2026-12-10T10:00:00", cliente: { codigo: "9-9999", nome: "CONSUMIDOR", documento: "", preferencia: "" } });
    const sem: VendaAbertaResposta = { success: true, statuscode: 200, venda: { Success: false, StatusCode: 404, Header: { N_CodigoCupom: 0 }, Itens: [] }, totais: null };
    expect(vendaDaResposta(sem)).toBeNull();
  });

  it("venda nova", () => {
    expect(
      vendaDaNova({ success: true, n_codigocupom: 13, n_controlecaixa: 346, d_data: "2026-12-10T10:00:00", cliente: { codigo: "9-9999", nome: "CONSUMIDOR" }, vendedor: { codigo: 1, nome: "A" } }),
    ).toMatchObject({ n_codigocupom: 13, cliente: { codigo: "9-9999", nome: "CONSUMIDOR" } });
  });
});
