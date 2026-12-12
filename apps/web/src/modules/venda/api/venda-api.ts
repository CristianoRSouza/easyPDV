import type {
  VendaAbertaErro,
  VendaAbertaResposta,
  VendaDescontoErro,
  VendaDescontoRequisicaoEntrada,
  VendaDescontoResposta,
  VendaEstornarErro,
  VendaEstornarRequisicaoEntrada,
  VendaEstornarResposta,
  VendaFormaPagtoListarErro,
  VendaFormaPagtoListarResposta,
  VendaItemAddErro,
  VendaItemAddRequisicaoEntrada,
  VendaItemAddResposta,
  VendaItemAtualizarErro,
  VendaItemAtualizarRequisicaoEntrada,
  VendaItemAtualizarResposta,
  VendaNovaErro,
  VendaNovaResposta,
} from "@easypdv/shared";
import { apiClient } from "@/shared/http/api-client";

/** Erro de negócio vem no corpo (rotas.md §0.3); só falha de infraestrutura lança. */
export type VendaAbertaResultado = VendaAbertaResposta | VendaAbertaErro;
export type VendaNovaResultado = VendaNovaResposta | VendaNovaErro;
export type ItemAddResultado = VendaItemAddResposta | VendaItemAddErro;
export type ItemAtualizarResultado = VendaItemAtualizarResposta | VendaItemAtualizarErro;
export type DescontoResultado = VendaDescontoResposta | VendaDescontoErro;
export type EstornarResultado = VendaEstornarResposta | VendaEstornarErro;
export type PagamentosResultado = VendaFormaPagtoListarResposta | VendaFormaPagtoListarErro;

/** `POST /venda/aberta`: sempre traz `venda`; sem venda → `Success:false` (decisoes.md item 3). */
export const buscarVendaAberta = (nControleCaixa: number) =>
  apiClient.post<VendaAbertaResultado>("/venda/aberta", { N_ControleCaixa: nControleCaixa });

export const abrirNovaVenda = (nControleCaixa: number, codigoOperador?: number) =>
  apiClient.post<VendaNovaResultado>("/venda/nova", { n_controlecaixa: nControleCaixa, n_codigooperador: codigoOperador });

export const adicionarItem = (corpo: VendaItemAddRequisicaoEntrada) => apiClient.post<ItemAddResultado>("/venda/item/add", corpo);

/** Quantidade TOTAL; estorno = quantidade 0 + estorno "S". */
export const atualizarItem = (corpo: VendaItemAtualizarRequisicaoEntrada) => apiClient.put<ItemAtualizarResultado>("/venda/item", corpo);

export const aplicarDesconto = (corpo: VendaDescontoRequisicaoEntrada) => apiClient.put<DescontoResultado>("/venda/desconto", corpo);

export const estornarVenda = (corpo: VendaEstornarRequisicaoEntrada) => apiClient.post<EstornarResultado>("/venda/estornar", corpo);

export const listarPagamentos = (nControleCaixa: number, nCodigoCupom: number) =>
  apiClient.get<PagamentosResultado>(`/venda/formapagto?n_controlecaixa=${nControleCaixa}&n_codigocupom=${nCodigoCupom}`);

/** Mensagem do erro de qualquer família (B usa `msgErro`, C `msgerro`, A e C' `erro`). */
export function mensagemErro(resposta: unknown, padrao: string): string {
  if (resposta && typeof resposta === "object") {
    const r = resposta as Record<string, unknown>;
    for (const k of ["msgErro", "msgerro", "erro", "error"]) {
      const v = r[k];
      if (typeof v === "string" && v.trim()) return v;
    }
  }
  return padrao;
}
