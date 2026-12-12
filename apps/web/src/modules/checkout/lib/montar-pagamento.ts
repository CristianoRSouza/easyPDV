import type { AdicionarPagamentoEntrada, BlocosExtrasPagamento } from "@/modules/pagamentos/api/tipos";
import { paraReais } from "@/modules/pagamentos/lib/centavos";
import { dataParaApi, hojeBrasilia } from "@/modules/pagamentos/lib/datas";

interface MontarPagamentoEntrada {
  nControleCaixa: number;
  nCodigoCupom: number;
  codigoForma: number;
  valorCentavos: number;
  extras?: BlocosExtrasPagamento;
  /** Data de hoje (Brasília) injetável para teste. */
  hoje?: string;
}

/**
 * Corpo do `/venda/formapagto/add`: `base` + os blocos que o diálogo devolveu. O que o diálogo não
 * informar do parcelamento fica à vista (1 parcela, prazo 0, vencimento hoje) — como o legado, mas
 * com a data de Brasília em vez de UTC (decisoes.md item 6).
 */
export function montarPagamento({ nControleCaixa, nCodigoCupom, codigoForma, valorCentavos, extras = {}, hoje = hojeBrasilia() }: MontarPagamentoEntrada): AdicionarPagamentoEntrada {
  const { base: baseExtra, parcelamento, ...blocos } = extras;
  return {
    base: {
      N_ControleCaixa: nControleCaixa,
      N_CodigoCupom: nCodigoCupom,
      N_Cod_FormaPagto: codigoForma,
      Valor: paraReais(valorCentavos),
      ...baseExtra,
    },
    parcelamento: { FoiInformado: false, Parcelas: 1, PrazoDias: 0, DataVencimento: dataParaApi(hoje), ...parcelamento },
    ...blocos,
  };
}

/** Mensagens de FK/conta da forma viram um aviso legível (mesma regra do legado). */
export function mensagemErroAdicionar(msgerro: string | undefined): string {
  if (msgerro && (msgerro.includes("FOREIGN KEY") || msgerro.includes("STR_CODIGOCONTA"))) {
    return "Esta forma de pagamento requer configuração de conta bancária no sistema. Use outra forma de pagamento.";
  }
  return msgerro || "Erro desconhecido";
}
