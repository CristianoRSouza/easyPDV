import type { ItemVenda, ItemVendaAberta, VendaAbertaResposta, VendaNovaResposta } from "@easypdv/shared";
import type { ItemCarrinho } from "@/modules/carrinho/lib/carrinho";
import type { VendaAberta } from "../hooks/venda-context";

/** Unidade e foto vêm do catálogo (`/produtos/pdv`); a venda não traz unidade. */
export interface InfoProduto {
  unidade?: string;
  foto?: string;
}

export const fotoDataUrl = (base64?: string | null) => (base64 ? `data:image/jpeg;base64,${base64}` : undefined);

/**
 * Foto do produto do catálogo: o base64 (`foto`, legado) ou, desde que o catálogo vem de `public`,
 * a URL de `public.products.image_url` (`fotoUrl`). Só aceita http(s).
 */
export function fotoDoProduto(p: { foto?: string | null; fotoUrl?: string | null }): string | undefined {
  const base64 = fotoDataUrl(p.foto);
  if (base64) return base64;
  return p.fotoUrl && /^https?:\/\//i.test(p.fotoUrl) ? p.fotoUrl : undefined;
}

/** Resposta de `/venda/item/add`, `PUT /venda/item` ou `PUT /venda/desconto` → item do carrinho. */
export function mapItemVenda(item: ItemVenda, info: InfoProduto = {}): ItemCarrinho {
  return {
    n_itemproduto: item.n_itemproduto,
    n_codigoproduto: item.n_codigoproduto,
    codigo: item.str_codigoproduto,
    descricao: item.str_descricao,
    unidade: info.unidade || "UN",
    foto: info.foto,
    estornado: false,
    ...valores(item.valores),
  };
}

/** Item de `/venda/aberta` (recuperação) → item do carrinho. */
export function mapItemVendaAberta(item: ItemVendaAberta, info: InfoProduto = {}): ItemCarrinho {
  const estornado = item.str_estornado === "S";
  return {
    n_itemproduto: item.n_itemproduto,
    n_codigoproduto: item.n_codigoproduto,
    codigo: item.str_codigoproduto,
    descricao: item.str_descricao,
    unidade: info.unidade || "UN",
    foto: fotoDataUrl(item.foto_base64) ?? info.foto,
    estornado,
    ...valores(item.valores),
  };
}

function valores(v: ItemVenda["valores"]) {
  return {
    quantidade: v.quantidade,
    preco_unitario_bruto: v.preco_unitario_bruto,
    preco_unitario_liquido: v.preco_unitario_liquido,
    total_item_bruto: v.total_item_bruto,
    total_item_liquido: v.total_item_liquido,
    desconto: v.desconto,
    acrescimo: v.acrescimo,
  };
}

/** `/venda/aberta` → venda do contexto (`null` = não há venda; decisoes.md item 3). */
export function vendaDaResposta(resposta: VendaAbertaResposta): VendaAberta | null {
  const v = resposta.venda;
  if (!v.Success || v.Header.N_CodigoCupom <= 0) return null;
  const h = v.Header;
  return {
    n_controlecaixa: h.N_ControleCaixa,
    n_codigocupom: h.N_CodigoCupom,
    d_data: h.D_Data,
    cliente: { codigo: h.STR_CodigoCliente, nome: h.STR_Cliente, documento: h.STR_DoctoCliente ?? "", preferencia: h.STR_PreferenciaCliente ?? "" },
  };
}

/** `/venda/nova` → venda do contexto. */
export function vendaDaNova(r: VendaNovaResposta): VendaAberta {
  return {
    n_controlecaixa: r.n_controlecaixa,
    n_codigocupom: r.n_codigocupom,
    d_data: r.d_data,
    cliente: { codigo: r.cliente.codigo, nome: r.cliente.nome, documento: r.cliente.documento ?? "", preferencia: r.cliente.preferencia ?? "" },
  };
}
