import type { ProdutoPdv } from "@easypdv/shared";

/** `N*M` da mini-calculadora do legado (`SearchBar.tsx:93`), aceitando vírgula como decimal. */
const PADRAO_MULTIPLICACAO = /^(\d+(?:[.,]\d+)?)\s*\*\s*(\d+(?:[.,]\d+)?)$/;

const numero = (s: string) => Number(s.replace(",", "."));

/** Arredonda a quantidade a 3 casas (gramas no KG). */
export const arredQuantidade = (n: number) => Math.round(n * 1000) / 1000;

/** Normaliza para comparar descrições: minúsculas, sem acento. */
export const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/** Produto cujo código interno ou código de barras é exatamente o texto. */
export function produtoPorCodigo(produtos: ProdutoPdv[], codigo: string): ProdutoPdv | undefined {
  const c = codigo.trim();
  if (!c) return undefined;
  return produtos.find((p) => p.codigoBarras === c) ?? (/^\d+$/.test(c) ? produtos.find((p) => p.codigoProduto === Number(c)) : undefined);
}

/** Filtro da grade: código, código de barras ou trecho da descrição. */
export function filtrarProdutos(produtos: ProdutoPdv[], termo: string): ProdutoPdv[] {
  const t = normalizar(termo);
  if (!t || PADRAO_MULTIPLICACAO.test(termo.trim())) return produtos;
  return produtos.filter(
    (p) => String(p.codigoProduto).startsWith(t) || p.codigoBarras.startsWith(t) || normalizar(p.descricao).includes(t),
  );
}

export type ResultadoBusca =
  /** Só define a quantidade (calculadora `N*M`). */
  | { tipo: "quantidade"; quantidade: number }
  /** Adiciona o produto; `quantidade` presente quando veio de `N*código`. */
  | { tipo: "produto"; produto: ProdutoPdv; quantidade?: number }
  | { tipo: "nenhum" };

/**
 * Enter no campo de busca. O legado só tinha a calculadora (`N*M` → quantidade) e a busca
 * não fazia nada. Aqui:
 * - `N*M` em que M é o código de barras de um produto → adiciona o produto com quantidade N
 *   (leitor depois de digitar "3*"). Só o EAN: códigos internos curtos colidiriam com a conta;
 * - `N*M` comum → quantidade = N×M;
 * - código, EAN ou descrição com um único resultado → adiciona o produto.
 */
export function interpretarBusca(texto: string, produtos: ProdutoPdv[]): ResultadoBusca {
  const t = texto.trim();
  if (!t) return { tipo: "nenhum" };
  const m = t.match(PADRAO_MULTIPLICACAO);
  if (m) {
    const [, a = "0", b = "0"] = m;
    const porCodigo = produtos.find((p) => p.codigoBarras !== "" && p.codigoBarras === b);
    if (porCodigo && numero(a) > 0) return { tipo: "produto", produto: porCodigo, quantidade: arredQuantidade(numero(a)) };
    const q = arredQuantidade(numero(a) * numero(b));
    return q > 0 ? { tipo: "quantidade", quantidade: q } : { tipo: "nenhum" };
  }
  const exato = produtoPorCodigo(produtos, t);
  if (exato) return { tipo: "produto", produto: exato };
  const filtrados = filtrarProdutos(produtos, t);
  if (filtrados.length === 1 && filtrados[0]) return { tipo: "produto", produto: filtrados[0] };
  return { tipo: "nenhum" };
}

/** Produto vendido a peso: a quantidade vem da balança. */
export const vendidoAPeso = (unidade: string) => /^kg$/i.test(unidade.trim());
