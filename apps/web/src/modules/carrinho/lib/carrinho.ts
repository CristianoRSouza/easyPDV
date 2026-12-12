import type { TotaisVenda } from "@easypdv/shared";

/** Item do carrinho na tela (porta do `CartItem` legado, só com o que a frente usa). */
export interface ItemCarrinho {
  n_itemproduto: number;
  n_codigoproduto: number;
  /** `str_codigoproduto` (código/EAN exibido). */
  codigo: string;
  descricao: string;
  unidade: string;
  /** `data:` URL da foto, quando houver. */
  foto?: string;
  estornado: boolean;
  quantidade: number;
  preco_unitario_bruto: number;
  preco_unitario_liquido: number;
  total_item_bruto: number;
  total_item_liquido: number;
  desconto: number;
  acrescimo: number;
}

export type Totais = TotaisVenda["totais"];
export type Descontos = TotaisVenda["descontos"];

export interface EstadoCarrinho {
  itens: ItemCarrinho[];
  totais: Totais | null;
  descontos: Descontos | null;
}

export const CARRINHO_VAZIO: EstadoCarrinho = { itens: [], totais: null, descontos: null };

export type AcaoCarrinho =
  | { tipo: "substituir"; itens: ItemCarrinho[]; totais?: TotaisVenda | null }
  /** Insere ou substitui pelo `n_itemproduto` (resposta de add/PUT). */
  | { tipo: "aplicarItem"; item: ItemCarrinho; totais?: TotaisVenda | null }
  | { tipo: "estornarItem"; n_itemproduto: number; totais?: TotaisVenda | null }
  /** Desconto geral: só os valores dos itens rateados mudam. */
  | { tipo: "aplicarRateio"; itens: Array<Pick<ItemCarrinho, "n_itemproduto"> & Partial<ItemCarrinho>>; totais: TotaisVenda }
  | { tipo: "limpar" };

/** Mais recente primeiro (mesma ordem do legado: `n_itemproduto` decrescente). */
export const ordenarItens = (itens: ItemCarrinho[]) => [...itens].sort((a, b) => b.n_itemproduto - a.n_itemproduto);

/**
 * Aplica o bloco `TotaisVenda` quando veio com `success`. No legado o mesmo bloco de
 * `setTotaisVenda/setDescontosVenda` estava repetido 6× no Index.
 */
function comTotais(estado: EstadoCarrinho, totais?: TotaisVenda | null): EstadoCarrinho {
  if (!totais?.success) return estado;
  return { ...estado, totais: totais.totais, descontos: totais.descontos };
}

export function reduzirCarrinho(estado: EstadoCarrinho, acao: AcaoCarrinho): EstadoCarrinho {
  switch (acao.tipo) {
    case "substituir":
      return comTotais({ itens: ordenarItens(acao.itens), totais: null, descontos: null }, acao.totais);
    case "aplicarItem": {
      const existe = estado.itens.some((i) => i.n_itemproduto === acao.item.n_itemproduto);
      const itens = existe
        ? estado.itens.map((i) => (i.n_itemproduto === acao.item.n_itemproduto ? { ...i, ...acao.item, foto: acao.item.foto ?? i.foto } : i))
        : [...estado.itens, acao.item];
      return comTotais({ ...estado, itens: ordenarItens(itens) }, acao.totais);
    }
    case "estornarItem":
      return comTotais(
        {
          ...estado,
          itens: estado.itens.map((i) =>
            i.n_itemproduto === acao.n_itemproduto ? { ...i, estornado: true } : i,
          ),
        },
        acao.totais,
      );
    case "aplicarRateio":
      return comTotais(
        {
          ...estado,
          itens: estado.itens.map((i) => {
            const novo = acao.itens.find((n) => n.n_itemproduto === i.n_itemproduto);
            return novo ? { ...i, ...novo } : i;
          }),
        },
        acao.totais,
      );
    case "limpar":
      return CARRINHO_VAZIO;
  }
}

/** Item ativo (não estornado) do mesmo produto: o legado soma a quantidade nele (PUT) em vez de criar outro. */
export const itemAtivoDoProduto = (itens: ItemCarrinho[], codigoProduto: number) =>
  itens.find((i) => i.n_codigoproduto === codigoProduto && !i.estornado);

export const temItensAtivos = (itens: ItemCarrinho[]) => itens.some((i) => !i.estornado);

export interface TotaisExibidos {
  subtotal: number;
  total: number;
  /** Desconto (negativo) ou acréscimo (positivo) geral em R$. */
  ajuste: number;
  /** Rótulo do percentual (" (10%)"), quando o ajuste foi em %. */
  percentual: string;
  qtdItens: number;
  qtdMercadorias: number;
}

/**
 * Valores do rodapé do carrinho. Os totais do backend mandam; sem eles (venda recém-
 * recuperada sem bloco de totais), soma os itens ativos. O legado usava `||`, e um total
 * legítimo de R$ 0,00 caía no cálculo local; aqui é `??`.
 */
export function calcularTotaisExibidos(estado: EstadoCarrinho): TotaisExibidos {
  const ativos = estado.itens.filter((i) => !i.estornado);
  const somaItens = arred(ativos.reduce((s, i) => s + i.total_item_liquido, 0));
  const subtotal = estado.totais?.total_bruto ?? somaItens;
  const total = estado.totais?.total_liquido ?? somaItens;
  const d = estado.descontos;
  const ajuste = d ? arred(d.desc_acre_dinh_prod + d.desc_acre_dinh_serv) : 0;
  const partes: string[] = [];
  if (d?.desc_acre_porc_prod) partes.push(` (${Math.abs(d.desc_acre_porc_prod)}%)`);
  if (d?.desc_acre_porc_serv) partes.push(` (${Math.abs(d.desc_acre_porc_serv)}% serv)`);
  return {
    subtotal,
    total,
    ajuste,
    percentual: partes.join(""),
    qtdItens: estado.totais?.qtd_itens ?? ativos.length,
    qtdMercadorias: estado.totais?.qtd_mercadorias ?? arred(ativos.reduce((s, i) => s + i.quantidade, 0)),
  };
}

const arred = (n: number) => Math.round(n * 100) / 100;
