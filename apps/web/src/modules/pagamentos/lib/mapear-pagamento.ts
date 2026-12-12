import type { PagamentoLancado } from "../api/tipos";
import { paraCentavos } from "./centavos";
import { somenteData } from "./datas";
import { COD_FORMA } from "./formas";

export type TipoPagamento = "dinheiro" | "cartao" | "pix" | "outro";

/** Uma parcela lançada, já no formato da tela (porta do `Payment` do legado, sem os ~40 campos soltos). */
export interface Pagamento {
  /** Único por parcela: item-areceber-índice (como o legado). */
  id: string;
  tipo: TipoPagamento;
  codigoForma: number;
  descricao: string;
  valorCentavos: number;
  itemFormaPagto: number;
  codigoAReceber: string;
  /** Chave do lançamento: agrupa as parcelas (decisoes.md item 11). */
  itemParcela: number;
  strParcela: string;
  prazo: number;
  /** "YYYY-MM-DD" ou "". */
  dataVencimento: string;
  numeroDocumento: string;
  numeroDocumentoDigito: string;
  nossoNumero: string;
  banco: { codContaBancaria: number; codigoBanco: string; agencia: string; conta: string; nome: string };
  tef: { nsu: string; autorizacao: string; descricaoDCP: string; operadora: string; adquirente: string; tefVinculado: string };
  cheque: { codigoDono: string; nomeDono: string } | null;
  delivery: PagamentoLancado["delivery"] | null;
}

/** O ícone/cor sai do texto da forma, como no legado (`dinheiro`/`cartão`/`pix`). */
export function tipoPelaDescricao(descricao: string): TipoPagamento {
  const d = descricao.toLowerCase();
  if (d.includes("dinheiro")) return "dinheiro";
  if (d.includes("cartão") || d.includes("cartao")) return "cartao";
  if (d.includes("pix")) return "pix";
  return "outro";
}

const txt = (v: string | null | undefined) => (v ?? "").trim();

/** Resposta de `GET /venda/formapagto` → `Pagamento` (porta de `CheckoutScreen.tsx:376-436`). */
export function mapearPagamento(item: PagamentoLancado, indice: number): Pagamento {
  const { base, parcelamento, banco, tef } = item;
  return {
    id: `${base.N_ItemFormaPagto}-${base.N_CodigoAReceber}-${indice}`,
    tipo: tipoPelaDescricao(base.STR_DescFormaPagto),
    codigoForma: base.N_Cod_FormaPagto,
    descricao: base.STR_DescFormaPagto,
    valorCentavos: paraCentavos(base.Valor),
    itemFormaPagto: base.N_ItemFormaPagto,
    codigoAReceber: txt(base.N_CodigoAReceber),
    itemParcela: parcelamento.ItemParcela,
    strParcela: txt(parcelamento.StrParcela),
    prazo: Math.round(parcelamento.Prazo || 0),
    dataVencimento: somenteData(parcelamento.DataVencimento),
    numeroDocumento: txt(parcelamento.NumeroDocumento),
    numeroDocumentoDigito: txt(parcelamento.NumeroDocumentoDigito),
    nossoNumero: txt(parcelamento.NossoNumero),
    banco: {
      codContaBancaria: banco.CodContaBancaria,
      codigoBanco: txt(banco.CodigoBanco),
      agencia: txt(banco.Agencia),
      conta: txt(banco.Conta),
      nome: txt(banco.NomeBanco),
    },
    tef: {
      nsu: txt(tef.NSU),
      autorizacao: txt(tef.Autorizacao),
      descricaoDCP: txt(tef.DescricaoDCP),
      operadora: txt(tef.OperadoraCartao),
      adquirente: txt(tef.Adquirente),
      tefVinculado: txt(tef.TefVinculado),
    },
    cheque: item.cheque && txt(item.cheque.CodigoClienteDonoCH) ? { codigoDono: txt(item.cheque.CodigoClienteDonoCH), nomeDono: txt(item.cheque.ClienteDonoCH) } : null,
    delivery: item.delivery ?? null,
  };
}

export const mapearPagamentos = (itens: PagamentoLancado[]) => itens.map(mapearPagamento);

export interface GrupoPagamentos {
  chave: string;
  itemParcela: number;
  pagamentos: Pagamento[];
  totalCentavos: number;
}

/** Agrupa as parcelas por `ItemParcela`, mantendo a ordem de chegada. */
export function agruparPagamentos(pagamentos: Pagamento[]): GrupoPagamentos[] {
  const grupos = new Map<string, GrupoPagamentos>();
  for (const p of pagamentos) {
    const chave = `${p.itemParcela}`;
    const g = grupos.get(chave) ?? { chave, itemParcela: p.itemParcela, pagamentos: [], totalCentavos: 0 };
    g.pagamentos.push(p);
    g.totalCentavos += p.valorCentavos;
    grupos.set(chave, g);
  }
  return [...grupos.values()];
}

const abreviar = (d: string) => d.replace(/PARCELADO LOJA/gi, "PARC. LOJA").replace(/PARCELADO ADM/gi, "PARC. ADM").replace(/AMERICAN EXPRESS/gi, "AMEX");

/** Título do grupo: "CARTÃO VISA CRÉDITO 3x" no cartão; "PRAZO Parcelado em 3x" nos demais. */
export function tituloGrupo(g: GrupoPagamentos, formatar: (centavos: number) => string): string {
  const p = g.pagamentos[0];
  if (!p) return "";
  const qtde = g.pagamentos.length;
  if (p.tef.operadora || p.tef.descricaoDCP) {
    const detalhes = [abreviar(p.tef.operadora), abreviar(p.tef.descricaoDCP)].filter(Boolean).join(" ");
    return `${p.descricao} ${detalhes} ${qtde}x`;
  }
  return qtde > 1 ? `${p.descricao} Parcelado em ${qtde}x ${formatar(p.valorCentavos)}` : `${p.descricao} - ${formatar(p.valorCentavos)}`;
}

/** Pagamento de cartão com TEF vinculado: excluir exige cancelar no pinpad antes. */
export function exigeCancelamentoTEF(p: Pagamento): boolean {
  const cartao = p.codigoForma === 6 || p.codigoForma === COD_FORMA.CARTAO_TEF || p.tipo === "cartao";
  return cartao && p.tef.nsu !== "" && p.tef.tefVinculado !== "";
}

/** Quantidade de parcelas do lançamento, pelo "01/06" (o legado priorizava o StrParcela). */
export function parcelasDoLancamento(p: Pagamento, tamanhoGrupo = 1): number {
  const total = Number(p.strParcela.split("/")[1]);
  return Number.isInteger(total) && total > 0 ? total : Math.max(1, tamanhoGrupo);
}

/** Dados mínimos para apagar: forma, item e a receber (este último pode faltar no cupom especial). */
export function podeExcluir(p: Pagamento): boolean {
  if (!p.itemFormaPagto || !p.codigoForma) return false;
  return p.codigoForma === COD_FORMA.CUPOM_ESPECIAL || p.codigoAReceber !== "";
}

/** O legado não deixava editar dinheiro. */
export const podeEditar = (p: Pagamento) => p.tipo !== "dinheiro" && p.itemFormaPagto > 0 && p.codigoAReceber !== "";

export const ehDelivery = (codigo: number) => codigo === COD_FORMA.DELIVERY || codigo === COD_FORMA.RECEBER_NA_ENTREGA;
