import type { ItemVenda, ProdutoPdv, TotaisVenda } from "@easypdv/shared";

/** Dados de teste da frente de caixa (formato exato dos contratos do @easypdv/shared). */
export function totais(totalBruto: number, totalLiquido = totalBruto, extra: Partial<TotaisVenda["descontos"]> = {}, qtd = 1): TotaisVenda {
  return {
    success: true,
    n_controlecaixa: 346,
    n_codigocupom: 12,
    totais: { total_bruto: totalBruto, total_liquido: totalLiquido, total_custo: 0, total_outros_receb: 0, qtd_itens: qtd, qtd_mercadorias: qtd },
    descontos: { desc_acre_porc_prod: 0, desc_acre_dinh_prod: 0, desc_acre_porc_serv: 0, desc_acre_dinh_serv: 0, ...extra },
  };
}

export function itemVenda(n: number, codigo: number, descricao: string, qtd: number, preco: number): ItemVenda {
  return {
    n_controlecaixa: 346,
    n_codigocupom: 12,
    n_itemproduto: n,
    n_codigoproduto: codigo,
    str_codigoproduto: String(codigo),
    str_descricao: descricao,
    valores: {
      quantidade: qtd,
      preco_unitario_bruto: preco,
      preco_unitario_liquido: preco,
      total_item_bruto: qtd * preco,
      desconto: 0,
      acrescimo: 0,
      total_item_liquido: qtd * preco,
    },
  };
}

export const PRODUTOS: ProdutoPdv[] = [
  { codigoProduto: 1, codigoBarras: "7891000100103", descricao: "Café expresso", precoVenda: 5.5, unidade: "UN", foto: "" },
  { codigoProduto: 2, codigoBarras: "7891000200200", descricao: "Pão de queijo", precoVenda: 4.5, unidade: "UN", foto: "" },
  { codigoProduto: 30, codigoBarras: "2000000000305", descricao: "Queijo minas", precoVenda: 49.9, unidade: "KG", foto: "" },
];
