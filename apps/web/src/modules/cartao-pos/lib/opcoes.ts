import type { PlanoCartao } from "@easypdv/shared";

/** Opções do passo 4 (mesmos valores do legado; vão no campo V2 `OpcaoPagamento`). */
export type OpcaoPagamentoPOS = "DEBITO" | "CREDITO" | "PARCELADO_LOJA" | "PARCELADO_ADM";

export interface OpcaoPOS {
  valor: OpcaoPagamentoPOS;
  rotulo: string;
  descricao: string;
  /** `n_codigodcp` do plano: 1 débito, 2 crédito à vista, 3 parcelado loja, 4 parcelado ADM. */
  codigoDcp: number;
  habilitada: boolean;
}

const OPCOES_BASE: Omit<OpcaoPOS, "habilitada">[] = [
  { valor: "DEBITO", rotulo: "Débito", descricao: "Pagamento à vista no débito", codigoDcp: 1 },
  { valor: "CREDITO", rotulo: "Crédito", descricao: "Pagamento à vista no crédito", codigoDcp: 2 },
  { valor: "PARCELADO_LOJA", rotulo: "Parcelado Loja", descricao: "Parcelamento pela loja", codigoDcp: 3 },
  { valor: "PARCELADO_ADM", rotulo: "Parcelado Adm", descricao: "Parcelamento administradora", codigoDcp: 4 },
];

export const codigoDcpDaOpcao = (opcao: OpcaoPagamentoPOS) => OPCOES_BASE.find((o) => o.valor === opcao)?.codigoDcp ?? 2;
export const rotuloDaOpcao = (opcao: OpcaoPagamentoPOS) => OPCOES_BASE.find((o) => o.valor === opcao)?.rotulo ?? opcao;
export const ehParcelado = (opcao: OpcaoPagamentoPOS) => opcao === "PARCELADO_LOJA" || opcao === "PARCELADO_ADM";

/** As 4 opções, habilitadas só as que o plano (bandeira + adquirente) tem. Sem plano: todas desabilitadas. */
export function opcoesDoPlano(plano: PlanoCartao[] | undefined): OpcaoPOS[] {
  const codigos = new Set((plano ?? []).map((p) => p.n_codigodcp.trim()));
  return OPCOES_BASE.map((o) => ({ ...o, habilitada: codigos.has(String(o.codigoDcp)) }));
}

/** Mantém a opção atual se habilitada; senão a primeira habilitada (ou a atual, se nenhuma). */
export function ajustarOpcao(atual: OpcaoPagamentoPOS, opcoes: OpcaoPOS[]): OpcaoPagamentoPOS {
  if (opcoes.find((o) => o.valor === atual)?.habilitada) return atual;
  return opcoes.find((o) => o.habilitada)?.valor ?? atual;
}

/**
 * Parcelas do plano para a opção parcelada, em ordem. Sem linhas no plano, 2..12 (fallback do
 * legado). À vista: [].
 */
export function parcelasDoPlano(plano: PlanoCartao[] | undefined, opcao: OpcaoPagamentoPOS): number[] {
  if (!ehParcelado(opcao)) return [];
  const dcp = String(codigoDcpDaOpcao(opcao));
  const lista = [...new Set((plano ?? []).filter((p) => p.n_codigodcp.trim() === dcp).map((p) => parseInt(p.n_parcela, 10)))]
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);
  return lista.length > 0 ? lista : Array.from({ length: 11 }, (_, i) => i + 2);
}

/** Filtro de texto das listas (adquirente, bandeira): sem caixa e sem acento. */
export function filtrarPorTexto<T>(itens: T[], texto: string, campo: (item: T) => string): T[] {
  const normalizar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const alvo = normalizar(texto.trim());
  if (!alvo) return itens;
  return itens.filter((i) => normalizar(campo(i)).includes(alvo));
}
