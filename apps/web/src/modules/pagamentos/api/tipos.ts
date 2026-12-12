import type {
  FormaPagamentoPdv,
  FormasPagamentoPdvErro,
  PagamentoLancado,
  PreferenciasFormaPagtoErro,
  PreferenciasFormaPagtoResposta,
  VendaFormaPagtoAddErro,
  VendaFormaPagtoAddRequisicaoEntrada,
  VendaFormaPagtoAddResposta,
  VendaFormaPagtoDeleteErro,
  VendaFormaPagtoDeleteRequisicaoEntrada,
  VendaFormaPagtoDeleteResposta,
  VendaFormaPagtoEditErro,
  VendaFormaPagtoEditRequisicaoEntrada,
  VendaFormaPagtoEditResposta,
  VendaFormaPagtoListarErro,
  VendaFormaPagtoListarResposta,
  VendaFormaPagtoPrazoErro,
  VendaFormaPagtoPrazoRequisicaoEntrada,
  VendaFormaPagtoPrazoResposta,
} from "@easypdv/shared";

export type { PagamentoLancado };

/** Forma de pagamento já com os códigos virtuais do front (-1 → 601 POS, -2 → 602 TEF). */
export type FormaPagamento = FormaPagamentoPdv;
export type FormasPagamentoResposta = FormaPagamentoPdv[] | FormasPagamentoPdvErro;

export type ListarPagamentosResposta = VendaFormaPagtoListarResposta | VendaFormaPagtoListarErro;

/** Corpo do `POST /venda/formapagto/add`: só `base` é obrigatório; a API completa o resto. */
export type AdicionarPagamentoEntrada = VendaFormaPagtoAddRequisicaoEntrada;
export type AdicionarPagamentoResposta = VendaFormaPagtoAddResposta | VendaFormaPagtoAddErro;

export type BlocoBaseAdd = AdicionarPagamentoEntrada["base"];
export type BlocoParcelamentoAdd = NonNullable<AdicionarPagamentoEntrada["parcelamento"]>;
export type BlocoBancoAdd = NonNullable<AdicionarPagamentoEntrada["banco"]>;
export type BlocoChequeAdd = NonNullable<AdicionarPagamentoEntrada["cheque"]>;
export type BlocoTefAdd = NonNullable<AdicionarPagamentoEntrada["tef"]>;
export type BlocoDeliveryAdd = NonNullable<AdicionarPagamentoEntrada["delivery"]>;

/** Blocos que cada diálogo devolve ao Checkout; a base (venda, forma, valor) o Checkout completa. */
export type BlocosExtrasPagamento = Omit<AdicionarPagamentoEntrada, "base"> & {
  base?: Partial<Pick<BlocoBaseAdd, "FormaPagtoCupomEspecial" | "CupomEspecialCodigo" | "CupomEspecialDescricao">>;
};

export type ExcluirPagamentoEntrada = VendaFormaPagtoDeleteRequisicaoEntrada;
export type ExcluirPagamentoResposta = VendaFormaPagtoDeleteResposta | VendaFormaPagtoDeleteErro;

export type EditarPagamentoEntrada = VendaFormaPagtoEditRequisicaoEntrada;
export type EditarPagamentoResposta = VendaFormaPagtoEditResposta | VendaFormaPagtoEditErro;

export type ConsultarPrazoEntrada = VendaFormaPagtoPrazoRequisicaoEntrada;
export type ConsultarPrazoResposta = VendaFormaPagtoPrazoResposta | VendaFormaPagtoPrazoErro;
export type DadosPrazo = VendaFormaPagtoPrazoResposta["data"];

export type PreferenciaResposta = PreferenciasFormaPagtoResposta | PreferenciasFormaPagtoErro;
