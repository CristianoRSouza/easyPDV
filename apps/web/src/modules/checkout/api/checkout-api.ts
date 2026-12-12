import type {
  VendaAbertaErro,
  VendaAbertaResposta,
  VendaFinalizarErro,
  VendaFinalizarRequisicaoEntrada,
  VendaFinalizarResposta,
} from "@easypdv/shared";
import { apiClient } from "@/shared/http/api-client";
import { paraCentavos } from "@/modules/pagamentos/lib/centavos";

export type FinalizarVendaResposta = VendaFinalizarResposta | VendaFinalizarErro;

/** O que o Checkout precisa da venda: total líquido (com desconto/frete) e cliente. */
export interface ResumoVenda {
  nCodigoCupom: number;
  totalCentavos: number;
  cliente: { codigo: string; nome: string; documento: string; preferencia: string };
}

/** `POST /venda/aberta`: total e cliente vêm do servidor (o frete do delivery muda o total). */
export async function obterResumoVenda(nControleCaixa: number): Promise<ResumoVenda | null> {
  const r = await apiClient.post<VendaAbertaResposta | VendaAbertaErro>("/venda/aberta", { N_ControleCaixa: nControleCaixa });
  if (!r?.success) throw new Error(r?.msgerro || "Erro ao consultar a venda aberta.");
  if (!r.venda.Success) return null;
  const h = r.venda.Header;
  return {
    nCodigoCupom: h.N_CodigoCupom,
    totalCentavos: paraCentavos(r.totais?.totais.total_liquido ?? 0),
    cliente: { codigo: h.STR_CodigoCliente, nome: h.STR_Cliente, documento: h.STR_DoctoCliente ?? "", preferencia: h.STR_PreferenciaCliente ?? "" },
  };
}

/** `POST /venda/finalizar` (decisoes.md item 1): confere a quitação e fecha a venda no servidor. */
export function finalizarVenda(e: VendaFinalizarRequisicaoEntrada): Promise<FinalizarVendaResposta> {
  return apiClient.post<FinalizarVendaResposta>("/venda/finalizar", e);
}
