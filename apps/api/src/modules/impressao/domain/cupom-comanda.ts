/**
 * Cupom NÃO fiscal da comanda (`POST /impressao/cupom`), em texto de 48 colunas. Função pura.
 * Valores em CENTAVOS.
 */

export const LARGURA_CUPOM = 48;

export interface ProdutoDoCupom {
  descricao: string;
  quantidade: number;
  valorUnitarioCentavos: number;
  valorTotalCentavos: number;
}

function reais(c: number): string {
  const sinal = c < 0 ? "-" : "";
  const a = Math.abs(c);
  return `${sinal}${String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${String(a % 100).padStart(2, "0")}`;
}

function par(esq: string, dir: string): string {
  const max = LARGURA_CUPOM - dir.length - 1;
  const e = esq.length > max ? esq.slice(0, max) : esq;
  return e + " ".repeat(LARGURA_CUPOM - e.length - dir.length) + dir;
}

function qtd(q: number): string {
  return Number.isInteger(q) ? String(q) : q.toFixed(3).replace(".", ",");
}

export function montarCupomComanda(p: { comanda: string; produtos: ProdutoDoCupom[]; totalCentavos: number; emitidoEm: string }): string[] {
  const l: string[] = [];
  const titulo = `COMANDA ${p.comanda}`;
  l.push(" ".repeat(Math.max(0, Math.floor((LARGURA_CUPOM - titulo.length) / 2))) + titulo);
  l.push("NAO E DOCUMENTO FISCAL");
  l.push(p.emitidoEm);
  l.push("-".repeat(LARGURA_CUPOM));
  for (const it of p.produtos) {
    l.push(it.descricao.slice(0, LARGURA_CUPOM));
    l.push(par(`  ${qtd(it.quantidade)} x ${reais(it.valorUnitarioCentavos)}`, reais(it.valorTotalCentavos)));
  }
  l.push("-".repeat(LARGURA_CUPOM));
  const soma = p.produtos.reduce((a, it) => a + it.valorTotalCentavos, 0);
  l.push(par("TOTAL R$", reais(p.totalCentavos)));
  if (soma !== p.totalCentavos) l.push(par("(soma dos itens R$)", reais(soma)));
  l.push("=".repeat(LARGURA_CUPOM));
  return l;
}
