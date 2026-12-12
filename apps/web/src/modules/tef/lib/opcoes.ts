import { CreditCard, Calendar, Hash, Wallet, type LucideIcon } from "lucide-react";
import type { AgenteTefAutorizacaoRequisicao } from "@easypdv/shared";

export type OpcaoPagamentoTEF = "1" | "2" | "3" | "4";
export type TipoTransacaoTEF = "DEBITO" | "CREDITO_AVISTA" | "CREDITO_PARCELADO_LOJA" | "CREDITO_PARCELADO_ADM";

export const OPCOES_PAGAMENTO_TEF: ReadonlyArray<{ id: OpcaoPagamentoTEF; label: string; descricao: string; icon: LucideIcon }> = [
  { id: "1", label: "Débito", descricao: "Pagamento à vista no débito", icon: Wallet },
  { id: "2", label: "Crédito", descricao: "Pagamento à vista no crédito", icon: CreditCard },
  { id: "3", label: "Parcelado Loja", descricao: "Parcelamento pela loja", icon: Calendar },
  { id: "4", label: "Parcelado ADM", descricao: "Parcelamento administradora", icon: Hash },
];

export const opcaoParcelada = (opcao: OpcaoPagamentoTEF | null) => opcao === "3" || opcao === "4";

/** Corpo do `POST /v2/charge/authorization` (tabela de `tef-local.md` §3). */
export function montarAutorizacao(valorCentavos: number, opcao: OpcaoPagamentoTEF, parcelas: number): AgenteTefAutorizacaoRequisicao {
  const n = opcaoParcelada(opcao) ? Math.max(1, Math.trunc(parcelas) || 1) : 1;
  switch (opcao) {
    case "1":
      return { amount: valorCentavos, paymentType: "Debit", installmentType: "None", installmentNumber: 1 };
    case "2":
      return { amount: valorCentavos, paymentType: "Credit", installmentType: "None", installmentNumber: 1 };
    case "3":
      return { amount: valorCentavos, paymentType: "Credit", installmentType: "Merchant", installmentNumber: n };
    case "4":
      return { amount: valorCentavos, paymentType: "Credit", installmentType: "Issuer", installmentNumber: n };
  }
}

/** `tef_tipo_transacao` do finalizar (`CartaoTEFDialog.tsx:76-84`): parcelado em 1× vira à vista. */
export function tipoTransacaoFinalizar(opcao: OpcaoPagamentoTEF, parcelas: number): TipoTransacaoTEF {
  switch (opcao) {
    case "1":
      return "DEBITO";
    case "2":
      return "CREDITO_AVISTA";
    case "3":
      return parcelas > 1 ? "CREDITO_PARCELADO_LOJA" : "CREDITO_AVISTA";
    case "4":
      return parcelas > 1 ? "CREDITO_PARCELADO_ADM" : "CREDITO_AVISTA";
  }
}

/** `tef_tipo_transacao` do cancelar, derivado do `DescricaoDCP` (`CancelarTEFDialog.tsx:274-295`). */
export function tipoTransacaoCancelamento(descricaoDCP: string | undefined, parcelas: number | undefined): string {
  if (!descricaoDCP) return "CREDITO_AVISTA";
  const d = descricaoDCP.toUpperCase();
  const n = parcelas && parcelas > 0 ? Math.trunc(parcelas) : 1;
  if (d.includes("DÉBITO") || d.includes("DEBITO")) return "DEBITO";
  if (d.includes("PARCELADO") && d.includes("LOJA")) return `CREDITO_PARCELADO_LOJA_${n}X`;
  if (d.includes("PARCELADO") && d.includes("ADM")) return `CREDITO_PARCELADO_ADM_${n}X`;
  if (d.includes("PARCELADO")) return `CREDITO_PARCELADO_${n}X`;
  return "CREDITO_AVISTA";
}
