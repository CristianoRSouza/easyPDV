/**
 * Regras puras do TEF: NSU, vocabulário de tipo de transação, eventos e comprovantes.
 */

/**
 * NSU sem zeros à esquerda (o legado ora aplica `padStart(9)`, ora não) — é a chave de
 * idempotência `(terminal, nsu)`. Devolve null se não for só dígitos.
 */
export function normalizarNsu(nsu: string | null | undefined): string | null {
  const s = (nsu ?? "").trim();
  if (!/^\d+$/.test(s)) return null;
  return s.replace(/^0+(?=\d)/, "");
}

export type TipoTransacaoTef = "debit" | "credit" | "credit_installment_merchant" | "credit_installment_issuer";

export interface TipoMapeado {
  tipo: TipoTransacaoTef;
  /** CodigoDCP do legado: 1 débito, 2 crédito à vista, 3 parcelado loja, 4 parcelado ADM. */
  dcp: 1 | 2 | 3 | 4;
  /** Parcelas embutidas no texto (`_3X`), quando houver. */
  parcelas: number | null;
}

/**
 * Mapeia as DUAS grafias do legado para o vocabulário único do banco:
 * finalizar: DEBITO | CREDITO_AVISTA | CREDITO_PARCELADO_LOJA | CREDITO_PARCELADO_ADM;
 * cancelar: as mesmas e `CREDITO_PARCELADO[_LOJA|_ADM]_{n}X` (sem LOJA/ADM = parcelado loja).
 */
export function mapearTipoTransacao(texto: string): TipoMapeado | null {
  const t = texto.trim().toUpperCase();
  if (t === "DEBITO") return { tipo: "debit", dcp: 1, parcelas: 1 };
  if (t === "CREDITO_AVISTA") return { tipo: "credit", dcp: 2, parcelas: 1 };
  const m = /^CREDITO_PARCELADO(_LOJA|_ADM)?(?:_(\d+)X)?$/.exec(t);
  if (!m) return null;
  const parcelas = m[2] ? Number(m[2]) : null;
  if (m[1] === "_ADM") return { tipo: "credit_installment_issuer", dcp: 4, parcelas };
  return { tipo: "credit_installment_merchant", dcp: 3, parcelas };
}

export const EVENTO_TEF = {
  CANCELAMENTO: "cancellation",
  CONFIRMACAO: "confirmation",
  DESFAZIMENTO: "reversal",
  REIMPRESSAO: "reprint",
  CARGA_TABELAS: "pinpad_init",
  DESATIVACAO: "pinpad_deactivation",
} as const;

export type TipoEventoTef = keyof typeof EVENTO_TEF;

/** Novo status da transação depois de um evento bem-sucedido (null = não muda). */
export function statusAposEvento(tipo: TipoEventoTef, statusAtual: string, sucesso: boolean): "approved" | "cancelled" | "reversed" | null {
  if (!sucesso) return null;
  if (tipo === "CANCELAMENTO" && (statusAtual === "approved" || statusAtual === "pending")) return "cancelled";
  if (tipo === "DESFAZIMENTO" && (statusAtual === "approved" || statusAtual === "pending")) return "reversed";
  if (tipo === "CONFIRMACAO" && statusAtual === "pending") return "approved";
  return null;
}

function comoLinhas(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
  if (typeof v === "string" && v.trim()) return v.split(/\r?\n/);
  return [];
}

/**
 * Linhas do comprovante a partir do JSON do agente: `merchantReceipt` (via do estabelecimento) e
 * `cardholderReceipt` (via do cliente), no próprio objeto ou em `charge`.
 */
export function linhasDoComprovante(payload: unknown): string[] {
  if (!payload || typeof payload !== "object") return [];
  const p = payload as Record<string, unknown>;
  const fonte = p.merchantReceipt || p.cardholderReceipt ? p : ((p.charge as Record<string, unknown> | undefined) ?? {});
  const loja = comoLinhas(fonte.merchantReceipt);
  const cliente = comoLinhas(fonte.cardholderReceipt);
  const linhas: string[] = [];
  if (loja.length) linhas.push("--- VIA ESTABELECIMENTO ---", ...loja);
  if (cliente.length) linhas.push(...(linhas.length ? [""] : []), "--- VIA CLIENTE ---", ...cliente);
  return linhas;
}

/** Nome do adquirente dentro do JSON da autorização (`charge.acquirerName`). */
export function adquirenteDoPayload(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  const charge = (p.charge as Record<string, unknown> | undefined) ?? p;
  return typeof charge.acquirerName === "string" && charge.acquirerName.trim() ? charge.acquirerName.trim() : null;
}
