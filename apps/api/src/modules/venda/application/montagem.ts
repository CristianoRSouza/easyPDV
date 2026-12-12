import type { ItemVenda, ItemVendaAberta, TotaisVenda, ValoresItemVenda } from "@easypdv/shared";
import type { ItemRow, VendaRow } from "../infrastructure/venda.repository";

/** Linhas do banco → blocos do contrato legado (TotaisVenda, item). Sem regra, só forma. */

export function montarTotais(v: VendaRow): TotaisVenda {
  return {
    success: true,
    n_controlecaixa: v.cash_session_id,
    n_codigocupom: v.number,
    totais: {
      total_bruto: v.gross_total,
      total_liquido: v.net_total,
      total_custo: v.cost_total,
      total_outros_receb: v.other_receipts_total,
      qtd_itens: v.items_count,
      qtd_mercadorias: v.goods_quantity,
    },
    descontos: {
      desc_acre_porc_prod: v.product_adjustment_percent,
      desc_acre_dinh_prod: v.product_adjustment_amount,
      desc_acre_porc_serv: v.service_adjustment_percent,
      desc_acre_dinh_serv: v.service_adjustment_amount,
      str_tipo_desconto: v.adjustment_type === "percent" ? "%" : "R$",
    },
  };
}

export function montarValores(i: ItemRow): ValoresItemVenda {
  return {
    quantidade: i.quantity,
    preco_unitario_bruto: i.unit_price_gross,
    preco_unitario_liquido: i.unit_price_net,
    total_item_bruto: i.total_gross,
    desconto: i.discount_amount,
    acrescimo: i.surcharge_amount,
    total_item_liquido: i.total_net,
  };
}

export function montarItem(v: Pick<VendaRow, "cash_session_id" | "number">, i: ItemRow): ItemVenda {
  return {
    n_controlecaixa: v.cash_session_id,
    n_codigocupom: v.number,
    n_itemproduto: i.line_number,
    n_codigoproduto: i.n_codigoproduto,
    str_codigoproduto: i.product_code,
    str_descricao: i.description,
    valores: montarValores(i),
  };
}

export function montarItemAberta(i: ItemRow, foto: string | undefined): ItemVendaAberta {
  return {
    n_itemproduto: i.line_number,
    n_codigoproduto: i.n_codigoproduto,
    str_codigoproduto: i.product_code,
    str_descricao: i.description,
    str_estornado: i.is_voided ? "S" : "N",
    foto_base64: foto ?? "",
    valores: montarValores(i),
  };
}

/** `receipt_preference` → letra que o front legado guarda (`'E'` = e-mail). */
export function preferenciaDoCliente(p: string | null): string {
  return p === "email" ? "E" : "";
}
