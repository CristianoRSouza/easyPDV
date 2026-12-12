/**
 * Pagamentos da venda (rotas.md §7). Família C (tudo minúsculo), com corpos
 * de requisição em PascalCase em `add` e `edit`, como o legado.
 */
import { z } from "zod";
import {
  booleanoFlex,
  codigoPositivo,
  dataFlex,
  dataOuVazio,
  erroFamiliaC,
  idLiberacao,
  inteiroFlex,
  numeroFlex,
  textoFlex,
} from "./comum";

// GET /venda/formapagto?n_controlecaixa=&n_codigocupom= — cada elemento é UMA parcela.
export const vendaFormaPagtoListarRequisicao = z.object({
  n_controlecaixa: codigoPositivo,
  n_codigocupom: codigoPositivo,
});
export const pagamentoLancado = z.object({
  base: z.object({
    N_ControleCaixa: z.number().int(),
    N_CodigoCupom: z.number().int(),
    N_Cod_FormaPagto: z.number().int(),
    N_ItemFormaPagto: z.number().int(),
    Valor: z.number(),
    STR_DescFormaPagto: z.string(), // o ícone sai do texto (dinheiro/cartão/pix)
    N_CodigoAReceber: z.string(),
  }),
  parcelamento: z.object({
    /** Chave de agrupamento das parcelas de um lançamento (decisoes.md item 11). */
    ItemParcela: z.number().int(),
    StrParcela: z.string(), // "01/03"
    Prazo: z.number(),
    DataVencimento: z.string(),
    NumeroDocumento: z.string(),
    NumeroDocumentoDigito: z.string(),
    NossoNumero: z.string(),
  }),
  banco: z.object({
    CodContaBancaria: z.number().int(),
    CodigoBanco: z.string(),
    Agencia: z.string(),
    Conta: z.string(),
    NomeBanco: z.string(),
    CodigoConta: z.string().optional(), // tipado, não lido
  }),
  tef: z.object({
    NSU: z.string(),
    Autorizacao: z.string(),
    IDAdquirente: z.string().optional(), // tipado, não lido
    CodigoDCP: z.number().int().optional(), // tipado, não lido
    DescricaoDCP: z.string(),
    OperadoraCartao: z.string(),
    Adquirente: z.string(),
    CodPixE2E: z.string().optional(), // tipado, não lido
    TefVinculado: z.string(),
  }),
  cheque: z
    .object({
      CodigoClienteDonoCH: z.string(),
      ClienteDonoCH: z.string(),
    })
    .optional(),
  /** Lido pelo Checkout e não tipado no delphiApi. */
  delivery: z
    .object({
      Observacao: z.string(),
      FormaPagtoTexto: z.string(),
      ValorParaTroco: z.number(),
      Entrega: z.string(),
      ValorEntrega: z.number(),
      CodigoMotoboy: z.number().int(),
      NomeMotoboy: z.string(),
      TotalFrete: z.number(),
      Status: z.string(),
      StatusTexto: z.string(),
      Cliente: z.object({
        CodigoCliente: z.string(),
        NomeCliente: z.string(),
        Documento: z.string(),
        TipoDocto: z.string(),
        Endereco: z.string(),
        Numero: z.string(),
        Bairro: z.string(),
        Complemento: z.string(),
        Cep: z.string(),
        CodigoCidade: z.string(),
        Cidade: z.string(),
        Estado: z.string(),
      }),
    })
    .optional(),
});
export const vendaFormaPagtoListarResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int(),
  msgerro: z.string(),
  data: z.array(pagamentoLancado), // vazio → []
});
/** `statuscode 400` com `success:false` é tratado em silêncio pelo front. */
export const vendaFormaPagtoListarErro = erroFamiliaC;
export type PagamentoLancado = z.infer<typeof pagamentoLancado>;
export type VendaFormaPagtoListarRequisicao = z.infer<typeof vendaFormaPagtoListarRequisicao>;
export type VendaFormaPagtoListarRequisicaoEntrada = z.input<typeof vendaFormaPagtoListarRequisicao>;
export type VendaFormaPagtoListarResposta = z.infer<typeof vendaFormaPagtoListarResposta>;
export type VendaFormaPagtoListarErro = z.infer<typeof vendaFormaPagtoListarErro>;

// POST /venda/formapagto/add — o legado manda TODOS os blocos, com defaults.
// Aqui cada bloco é opcional e completado com os mesmos defaults do
// construtor do delphiApi (delphiApi.ts:1057-1120).
const texto = textoFlex.default("");

const blocoBaseAdd = z.object({
  N_ControleCaixa: codigoPositivo,
  N_CodigoCupom: codigoPositivo,
  N_Cod_FormaPagto: inteiroFlex,
  Valor: numeroFlex.pipe(z.number().positive("Valor deve ser maior que zero")),
  /** Forma fiscal (tPag) do cupom especial (forma 7); 0 nas demais. */
  FormaPagtoCupomEspecial: inteiroFlex.default(0),
  /** V2 (decisoes.md item 6): o legado descartava. */
  CupomEspecialCodigo: textoFlex.optional(),
  CupomEspecialDescricao: z.string().optional(),
});

const blocoParcelamentoAdd = z.object({
  FoiInformado: booleanoFlex.default(false),
  AtivarEntrada: booleanoFlex.default(false),
  PrazoDiasEntrada: inteiroFlex.default(0),
  DataEntradaISO: dataOuVazio.default(""),
  Parcelas: inteiroFlex.pipe(z.number().int().min(1)).default(1),
  PrazoDias: inteiroFlex.default(0),
  DataVencimento: dataOuVazio.default(""),
  /** O legado manda sempre `true` (bug do `|| true`). O web novo manda o escolhido. */
  ManterMesmoDiaMes: booleanoFlex.default(true),
});

const blocoBancoAdd = z.object({
  CodContaBancaria: inteiroFlex.default(0),
  CodigoConta: texto,
  CodigoBanco: texto,
  Agencia: texto,
  Digito: texto,
});

const blocoChequeAdd = z.object({
  C1: texto,
  Conta: texto,
  C2: texto,
  Comp: texto,
  NumeroCheque: texto,
  C3: texto,
  StatusConta: z.enum(["INSERT", "UPDATE", "BROWSE"]).default("BROWSE"),
  ClienteDonoCH: texto,
});

const blocoTefAdd = z.object({
  FoiInformado: booleanoFlex.default(false),
  /** STRING no legado: "1" POS, "0" TEF, "" sem cartão. */
  TefPos: textoFlex.pipe(z.enum(["", "0", "1"])).default(""),
  Autorizacao: texto,
  NSU: texto, // no POS é o CV/DOC/NSU digitado
  IDAdquirente: texto, // str_id do adquirente
  CodigoDCP: inteiroFlex.pipe(z.number().int().min(0).max(4)).default(0),
  CodigoOpCartao: inteiroFlex.default(0),
  /** V2 (decisoes.md item 6): o legado descartava estes campos. */
  Adquirente: z.string().optional(),
  Bandeira: z.string().optional(),
  CvDocNsu: textoFlex.optional(),
  OpcaoPagamento: textoFlex.optional(),
});

const blocoDeliveryAdd = z.object({
  FoiInformado: booleanoFlex.default(false),
  Observacao: texto,
  FormaPagtoTexto: texto, // descrição em maiúsculas
  ValorParaTroco: numeroFlex.default(0),
  TaxaEntrega: numeroFlex.default(0),
  ValorPago: numeroFlex.default(0),
  CodigoMotoboy: inteiroFlex.default(0),
  StatusCliente: z.enum(["INSERT", "EDIT", "BROWSE"]).default("BROWSE"),
  CodigoCliente: texto,
  NomeCliente: texto,
  CodigoCidade: texto,
  Endereco: texto,
  Bairro: texto,
  Complemento: texto,
  Telefone: texto, // só dígitos
  NumeroEndereco: texto,
  CodigoLoja: inteiroFlex.default(0),
});

export const vendaFormaPagtoAddRequisicao = z.object({
  base: blocoBaseAdd,
  parcelamento: blocoParcelamentoAdd.prefault({}),
  banco: blocoBancoAdd.prefault({}),
  cheque: blocoChequeAdd.prefault({}),
  tef: blocoTefAdd.prefault({}),
  delivery: blocoDeliveryAdd.prefault({}),
  /** V2 (decisoes.md item 8): liberação de crédito acima do limite. */
  id_liberacao: idLiberacao.optional(),
});
export const vendaFormaPagtoAddResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int(),
  msgerro: z.string(),
  n_controlecaixa: z.number().int(),
  n_codigocupom: z.number().int(),
  n_cod_formapagto: z.number().int(),
  str_descformapagto: z.string(),
  valor: z.number(),
  parcelas: z.number().int(),
  prazodias: z.number(),
  datavencimento: z.string(),
  n_itemformapagto: z.number().int(),
  n_codigoareceber: z.string(),
});
/** Mensagens com "FOREIGN KEY"/"STR_CODIGOCONTA" viram aviso de conta bancária no front. */
export const vendaFormaPagtoAddErro = erroFamiliaC;
export type VendaFormaPagtoAddRequisicao = z.infer<typeof vendaFormaPagtoAddRequisicao>;
export type VendaFormaPagtoAddRequisicaoEntrada = z.input<typeof vendaFormaPagtoAddRequisicao>;
export type VendaFormaPagtoAddResposta = z.infer<typeof vendaFormaPagtoAddResposta>;
export type VendaFormaPagtoAddErro = z.infer<typeof vendaFormaPagtoAddErro>;

// POST /venda/formapagto/delete — apaga o lançamento inteiro (todas as parcelas).
export const vendaFormaPagtoDeleteRequisicao = z.object({
  n_controlecaixa: codigoPositivo,
  n_codigocupom: codigoPositivo,
  n_cod_formapagto: inteiroFlex,
  n_itemformapagto: inteiroFlex,
  /** "" só é válido na forma 7 (cupom especial). */
  n_codigoareceber: textoFlex.default(""),
});
export const vendaFormaPagtoDeleteResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int(),
  msgerro: z.string(),
  operacao: z.string(),
  n_controlecaixa: z.number().int(),
  n_codigocupom: z.number().int(),
  n_itemformapagto: z.number().int(),
  n_cod_formapagto: z.number().int(),
  n_codigoareceber: z.string(),
});
export const vendaFormaPagtoDeleteErro = erroFamiliaC;
export type VendaFormaPagtoDeleteRequisicao = z.infer<typeof vendaFormaPagtoDeleteRequisicao>;
export type VendaFormaPagtoDeleteRequisicaoEntrada = z.input<typeof vendaFormaPagtoDeleteRequisicao>;
export type VendaFormaPagtoDeleteResposta = z.infer<typeof vendaFormaPagtoDeleteResposta>;
export type VendaFormaPagtoDeleteErro = z.infer<typeof vendaFormaPagtoDeleteErro>;

// POST /venda/formapagto/edit — corpo PascalCase; `DataVencimento` em ISO
// completo com fuso ("…T15:00:00.000Z").
export const vendaFormaPagtoEditRequisicao = z.object({
  N_ControleCaixa: codigoPositivo,
  N_CodigoCupom: codigoPositivo,
  N_ItemFormaPagto: inteiroFlex,
  N_CodigoAReceber: textoFlex,
  Valor: numeroFlex.pipe(z.number().positive("Valor deve ser maior que zero")),
  DataVencimento: dataFlex,
  NumeroDocumento: textoFlex.default(""),
  CodContaBancaria: inteiroFlex.nullish(),
  /** V2 (decisoes.md item 8): liberação de crédito acima do limite (operação 26), como no add. */
  id_liberacao: idLiberacao.optional(),
});
export const vendaFormaPagtoEditResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int(),
  msgerro: z.string(),
  n_controlecaixa: z.number().int().optional(),
  n_codigocupom: z.number().int().optional(),
  n_itemformapagto: z.number().int().optional(),
  n_codigoareceber: z.string().optional(),
  valor: z.number().optional(),
  datavencimento: z.string().optional(),
  numerodocumento: z.string().optional(),
  codcontabancaria: z.number().int().optional(),
});
export const vendaFormaPagtoEditErro = erroFamiliaC;
export type VendaFormaPagtoEditRequisicao = z.infer<typeof vendaFormaPagtoEditRequisicao>;
export type VendaFormaPagtoEditRequisicaoEntrada = z.input<typeof vendaFormaPagtoEditRequisicao>;
export type VendaFormaPagtoEditResposta = z.infer<typeof vendaFormaPagtoEditResposta>;
export type VendaFormaPagtoEditErro = z.infer<typeof vendaFormaPagtoEditErro>;

// POST /venda/formapagto/prazo — prazo/parcelas padrão da forma (e do cliente).
export const vendaFormaPagtoPrazoRequisicao = z.object({
  n_cod_forma_pagto: inteiroFlex,
  parcela: inteiroFlex.default(1),
  ultimo_prazo: inteiroFlex.default(0),
  prazo_base: inteiroFlex.default(0),
  valor_entrada: numeroFlex.default(0),
  str_codigocliente: textoFlex.default("9-9999"),
  n_codigodetalhespagto: inteiroFlex.default(0),
});
export const vendaFormaPagtoPrazoResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int(),
  msgerro: z.string(),
  data: z.object({
    prazo: z.number(),
    qtde_parcelas: z.number().int(),
    data_hoje: z.string(), // data do servidor, base do cálculo
    /** Lido e não tipado: `true` trava entrada e nº de parcelas. */
    ativa_forma_cad: z.boolean().optional(),
  }),
});
export const vendaFormaPagtoPrazoErro = erroFamiliaC;
export type VendaFormaPagtoPrazoRequisicao = z.infer<typeof vendaFormaPagtoPrazoRequisicao>;
export type VendaFormaPagtoPrazoRequisicaoEntrada = z.input<typeof vendaFormaPagtoPrazoRequisicao>;
export type VendaFormaPagtoPrazoResposta = z.infer<typeof vendaFormaPagtoPrazoResposta>;
export type VendaFormaPagtoPrazoErro = z.infer<typeof vendaFormaPagtoPrazoErro>;

// POST /venda/formapagto/credito/verificar
export const vendaFormaPagtoCreditoVerificarRequisicao = z.object({
  str_codigocliente: textoFlex.pipe(z.string().trim().min(1, "Cliente não informado")),
  n_cod_forma_pagto: inteiroFlex,
  valor_validar: numeroFlex,
  credito_abreviado: booleanoFlex.default(false),
  n_controlecaixa: codigoPositivo,
  n_codigocupom: codigoPositivo,
  n_controleorcamento: inteiroFlex.default(0),
  n_codigoorcamento: inteiroFlex.default(0),
  qtdade_parcelas_forma_pagto: inteiroFlex.default(1),
  valor_total_compra: numeroFlex,
  foi_digitado_senha_liberacao_credito: booleanoFlex.default(false),
  foi_digitado_senha_liberacao_credito_fp: booleanoFlex.default(false),
  /** V2 (decisoes.md item 8): liberação já obtida. */
  id_liberacao: idLiberacao.optional(),
});
export const vendaFormaPagtoCreditoVerificarResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int(),
  msgerro: z.string(),
  data: z.object({
    autorizado: z.boolean(),
    precisa_confirmacao: z.boolean(), // true → "Liberar mediante senha" (operação 26)
    codigo_credito: z.number().int(),
    mensagem: z.string(), // pode conter \n
    mensagens_detalhe: z.array(z.string()),
  }),
});
export const vendaFormaPagtoCreditoVerificarErro = erroFamiliaC;
export type VendaFormaPagtoCreditoVerificarRequisicao = z.infer<typeof vendaFormaPagtoCreditoVerificarRequisicao>;
export type VendaFormaPagtoCreditoVerificarRequisicaoEntrada = z.input<typeof vendaFormaPagtoCreditoVerificarRequisicao>;
export type VendaFormaPagtoCreditoVerificarResposta = z.infer<typeof vendaFormaPagtoCreditoVerificarResposta>;
export type VendaFormaPagtoCreditoVerificarErro = z.infer<typeof vendaFormaPagtoCreditoVerificarErro>;
