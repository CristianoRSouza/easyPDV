/**
 * TEF (rotas.md §8, tef-local.md, decisoes.md item 7).
 *
 * Três grupos:
 *  1. Rotas do backend `/venda/tef/*` (família C, chaves de capitalização mista).
 *  2. `POST /tef/eventos` — NOVA na V2: auditoria de cancelamento, confirmação,
 *     desfazimento etc. feitos no administrativo TEF.
 *  3. O agente TEF local (`https://localhost:4090/v2`), chamado DIRETO pelo
 *     navegador. A API não implementa essas rotas; os esquemas servem ao web.
 */
import { z } from "zod";
import {
  codigoPositivo,
  erroFamiliaC,
  inteiroFlex,
  numeroFlex,
  textoFlex,
} from "./comum";

// ===========================================================================
// 1. Backend
// ===========================================================================

/** Corpo de `POST /v2/pinpad/init`, que vem como STRING JSON em `pinpad_body`. */
export const pinpadBody = z.object({
  applicationName: z.string(),
  applicationVersion: z.string(),
  cnpj: z.string(),
  activationCode: z.string(),
  contactless: z.boolean(),
  pinpadMessages: z.object({
    approvedMessage: z.string(),
    declinedMessage: z.string(),
    initializationMessage: z.string(),
    processingMessage: z.string(),
  }),
});
export type PinpadBody = z.infer<typeof pinpadBody>;

// POST /venda/tef/ativar-pinpad
export const tefAtivarPinpadRequisicao = z.object({
  codigo_terminal: inteiroFlex,
  CodigoLoja: inteiroFlex,
});
export const tefAtivarPinpadResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int(),
  msgerro: z.string(),
  codigo_terminal: z.number().int().optional(), // eco, não lido
  CodigoLoja: z.number().int().optional(), // eco, não lido
  modelo_tef: z.string().optional(), // não lido
  titulo_solucao_tef: z.string(), // default no front: "Solução TEF"
  /** Credencial sensível: vai CRUA no header Authorization do agente. Não logar. */
  aditum_token: z.string().min(1),
  /** String JSON com o formato de `pinpadBody`. */
  pinpad_body: z.string().refine(
    (s) => {
      try {
        return pinpadBody.safeParse(JSON.parse(s)).success;
      } catch {
        return false;
      }
    },
    { message: "pinpad_body deve ser um JSON com o corpo do /v2/pinpad/init" },
  ),
});
export const tefAtivarPinpadErro = erroFamiliaC;
export type TefAtivarPinpadRequisicao = z.infer<typeof tefAtivarPinpadRequisicao>;
export type TefAtivarPinpadRequisicaoEntrada = z.input<typeof tefAtivarPinpadRequisicao>;
export type TefAtivarPinpadResposta = z.infer<typeof tefAtivarPinpadResposta>;
export type TefAtivarPinpadErro = z.infer<typeof tefAtivarPinpadErro>;

/** Vocabulário de `tef_tipo_transacao` no finalizar (opções 1–4 da UI). */
export const TIPOS_TRANSACAO_TEF = [
  "DEBITO",
  "CREDITO_AVISTA",
  "CREDITO_PARCELADO_LOJA",
  "CREDITO_PARCELADO_ADM",
] as const;
export const tipoTransacaoTef = z.enum(TIPOS_TRANSACAO_TEF);

/**
 * Vocabulário do cancelar (CancelarTEFDialog.tsx:274-295): o de cima e também
 * `CREDITO_PARCELADO_LOJA_{n}X`, `CREDITO_PARCELADO_ADM_{n}X`, `CREDITO_PARCELADO_{n}X`.
 */
export const tipoTransacaoTefCancelamento = z
  .string()
  .regex(
    /^(DEBITO|CREDITO_AVISTA|CREDITO_PARCELADO_LOJA|CREDITO_PARCELADO_ADM|CREDITO_PARCELADO(_LOJA|_ADM)?_\d+X)$/,
    "tef_tipo_transacao inválido",
  );

/** Objeto JSON livre (persistido íntegro: contém os comprovantes). */
const payloadJson = z.record(z.string(), z.unknown());

const baseTransacaoTef = {
  N_ControleCaixa: codigoPositivo,
  N_CodigoCupom: codigoPositivo,
  CodigoLoja: inteiroFlex,
  origem_venda: z.string().default("PDV"),
  tef_nsu: textoFlex.pipe(z.string().trim().min(1, "NSU não informado")),
  tef_cod_autorizacao: textoFlex.default(""),
  tef_bandeira: z.string().default(""),
  tef_qtd_parcelas: inteiroFlex.pipe(z.number().int().min(1)).default(1),
};

// POST /venda/tef/finalizar-transacao — CRIA o pagamento TEF na venda.
// Idempotente por (terminal, NSU): repetir devolve o mesmo pagamento.
export const tefFinalizarTransacaoRequisicao = z.object({
  ...baseTransacaoTef,
  valor: numeroFlex.pipe(z.number().positive()), // charge.amount / 100
  tef_tipo_transacao: tipoTransacaoTef,
  /** Resposta INTEIRA de `/v2/charge/authorization`. */
  tef_payload: payloadJson,
});
export const tefFinalizarTransacaoResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int(),
  msgerro: z.string(),
  N_ControleCaixa: z.number().int(),
  N_CodigoCupom: z.number().int(),
  CodigoLoja: z.number().int(),
  transacao_aprovada: z.boolean(),
});
export const tefFinalizarTransacaoErro = erroFamiliaC;
export type TefFinalizarTransacaoRequisicao = z.infer<typeof tefFinalizarTransacaoRequisicao>;
export type TefFinalizarTransacaoRequisicaoEntrada = z.input<typeof tefFinalizarTransacaoRequisicao>;
export type TefFinalizarTransacaoResposta = z.infer<typeof tefFinalizarTransacaoResposta>;
export type TefFinalizarTransacaoErro = z.infer<typeof tefFinalizarTransacaoErro>;

// POST /venda/tef/cancelar-transacao — grava o cancelamento feito no pinpad.
export const tefCancelarTransacaoRequisicao = z.object({
  ...baseTransacaoTef,
  CodigoLoja: inteiroFlex.default(1), // front: `lojaInfo?.codigoLoja || 1`
  valor: numeroFlex.pipe(z.number().min(0)),
  tef_tipo_transacao: tipoTransacaoTefCancelamento,
  /** `{ canceled, charge, errors: [], status }`. */
  tef_payload: z.looseObject({
    canceled: z.boolean().optional(),
    charge: z.unknown().optional(),
    errors: z.array(z.unknown()).optional(),
    status: z.string().optional(),
  }),
});
export const tefCancelarTransacaoResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int(),
  msgerro: z.string(),
  N_ControleCaixa: z.number().int().optional(),
  N_CodigoCupom: z.number().int().optional(),
  CodigoLoja: z.number().int().optional(),
  transacao_aprovada: z.boolean().optional(),
});
export const tefCancelarTransacaoErro = erroFamiliaC;
export type TefCancelarTransacaoRequisicao = z.infer<typeof tefCancelarTransacaoRequisicao>;
export type TefCancelarTransacaoRequisicaoEntrada = z.input<typeof tefCancelarTransacaoRequisicao>;
export type TefCancelarTransacaoResposta = z.infer<typeof tefCancelarTransacaoResposta>;
export type TefCancelarTransacaoErro = z.infer<typeof tefCancelarTransacaoErro>;

// POST /venda/tef/reimprimir-comprovante — o front exige `success` E `reimpressao_ok`.
export const tefReimprimirComprovanteRequisicao = z.object({
  tef_nsu: textoFlex.pipe(z.string().trim().min(1, "NSU não informado")),
  /** `charge` cru do agente (contém `merchantReceipt`/`cardholderReceipt`). */
  tef_payload: payloadJson,
});
export const tefReimprimirComprovanteResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int().optional(),
  msgerro: z.string().optional(),
  tef_nsu: z.string().optional(),
  reimpressao_ok: z.boolean(),
});
export const tefReimprimirComprovanteErro = z.object({
  success: z.literal(false),
  statuscode: z.number().int().optional(),
  msgerro: z.string(),
  reimpressao_ok: z.literal(false).optional(),
});
export type TefReimprimirComprovanteRequisicao = z.infer<typeof tefReimprimirComprovanteRequisicao>;
export type TefReimprimirComprovanteRequisicaoEntrada = z.input<typeof tefReimprimirComprovanteRequisicao>;
export type TefReimprimirComprovanteResposta = z.infer<typeof tefReimprimirComprovanteResposta>;
export type TefReimprimirComprovanteErro = z.infer<typeof tefReimprimirComprovanteErro>;

// ===========================================================================
// 2. POST /tef/eventos — NOVA na V2 (decisoes.md item 7). Família C.
// ===========================================================================

export const TIPOS_EVENTO_TEF = [
  "CANCELAMENTO",
  "CONFIRMACAO",
  "DESFAZIMENTO",
  "REIMPRESSAO",
  "CARGA_TABELAS",
  "DESATIVACAO",
] as const;
const EVENTOS_COM_NSU: ReadonlyArray<(typeof TIPOS_EVENTO_TEF)[number]> = [
  "CANCELAMENTO",
  "CONFIRMACAO",
  "DESFAZIMENTO",
  "REIMPRESSAO",
];

export const tefEventosRequisicao = z
  .object({
    tipo_evento: z.enum(TIPOS_EVENTO_TEF),
    origem: z.enum(["ADMINISTRATIVO", "CHECKOUT"]).default("ADMINISTRATIVO"),
    /** Resultado no agente (ex.: `canceled===true`, erro -1950 conta como sucesso). */
    sucesso: z.boolean(),
    /** NSU como veio do agente; a API normaliza o padding de 9 dígitos. */
    tef_nsu: textoFlex.optional(),
    valor: numeroFlex.optional(),
    mensagem: z.string().optional(),
    codigo_terminal: inteiroFlex.optional(), // sem ele vale o do token
    CodigoLoja: inteiroFlex.optional(),
    N_ControleCaixa: inteiroFlex.optional(),
    N_CodigoCupom: inteiroFlex.optional(),
    /** Resposta crua do agente, persistida para auditoria. */
    tef_payload: z.unknown().optional(),
  })
  .refine(
    (e) => !EVENTOS_COM_NSU.includes(e.tipo_evento) || (e.tef_nsu ?? "").trim() !== "",
    { message: "NSU obrigatório para este tipo de evento", path: ["tef_nsu"] },
  );
export const tefEventosResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int(),
  msgerro: z.string(),
  id_evento: z.string(),
});
export const tefEventosErro = erroFamiliaC;
export type TefEventosRequisicao = z.infer<typeof tefEventosRequisicao>;
export type TefEventosRequisicaoEntrada = z.input<typeof tefEventosRequisicao>;
export type TefEventosResposta = z.infer<typeof tefEventosResposta>;
export type TefEventosErro = z.infer<typeof tefEventosErro>;

// ===========================================================================
// 3. Agente TEF local — https://localhost:4090/v2 (tef-local.md)
//    Header `Authorization: <aditum_token>` CRU, sem "Bearer".
//    Objetos "loose": o agente é de terceiros e os campos extras são mantidos.
// ===========================================================================

const codigoErro = z.union([z.string(), z.number()]);

/** Erro devolvido pelo agente. `code: -1950` = transação já cancelada. */
export const erroAgenteTef = z.looseObject({
  errorCode: codigoErro.optional(),
  code: codigoErro.optional(),
  description: z.string().optional(),
  message: z.string().optional(),
});
export type ErroAgenteTef = z.infer<typeof erroAgenteTef>;

/** Transação (charge) do agente. */
export const chargeAgenteTef = z.looseObject({
  acquirerName: z.string().optional(),
  acquirerNsu: z.string().optional(),
  aid: z.string().optional(),
  amount: z.number().optional(), // centavos
  authorizationCode: z.string().optional(),
  authorizationResponseCode: z.string().optional(),
  brand: z.string().optional(),
  cancelationDateTime: z.string().nullish(),
  captureDateTime: z.string().nullish(),
  cardHolderName: z.string().nullish(),
  cardNumber: z.string().optional(),
  creationDateTime: z.string().optional(),
  installmentNumber: z.number().int().optional(),
  installmentType: z.string().optional(),
  isApproved: z.boolean().optional(),
  isCanceled: z.boolean().optional(),
  isCaptured: z.boolean().optional(),
  merchantChargeId: z.string().optional(), // NSU de fallback: `.slice(-9)`
  merchantTransactionId: z.string().nullish(),
  metadata: z.unknown().optional(),
  nsu: z.string().optional(),
  origin: z.unknown().optional(),
  paymentType: z.string().optional(),
  transactionId: z.string().optional(),
  cardholderReceipt: z.array(z.string()).nullish(),
  merchantReceipt: z.array(z.string()).nullish(),
});
export type ChargeAgenteTef = z.infer<typeof chargeAgenteTef>;

/** Parâmetro de caminho `{nsu}` (com ou sem padding conforme a rota). */
export const agenteTefNsuParams = z.object({
  nsu: z.string().trim().regex(/^\d+$/, "NSU deve conter só dígitos"),
});
export type AgenteTefNsuParams = z.infer<typeof agenteTefNsuParams>;

// GET /v2/status
export const agenteTefStatusResposta = z.looseObject({
  status: z.string(), // "Initialized" | "Ok" | ...
  paymentInProgress: z.boolean().optional(),
  terminalInfo: z
    .looseObject({
      contactlessSupported: z.boolean().optional(),
      manufacturer: z.string().optional(),
      model: z.string().optional(),
      serialNumber: z.string().optional(),
    })
    .nullish(),
  errors: z.array(erroAgenteTef).optional(),
});
export type AgenteTefStatusResposta = z.infer<typeof agenteTefStatusResposta>;

// POST /v2/pinpad/init — corpo = JSON.parse(pinpad_body).
export const agenteTefPinpadInitRequisicao = pinpadBody;
export const agenteTefPinpadInitResposta = z.looseObject({
  success: z.boolean(),
  availableBrands: z.array(z.string()).optional(),
  errors: z.array(z.union([z.string(), erroAgenteTef])).optional(),
  hostInfo: z.looseObject({}).nullish(),
  merchantInfo: z
    .looseObject({
      acquirers: z.array(z.unknown()).optional(),
      fantasyName: z.string().optional(),
      id: z.string().optional(),
      isActive: z.boolean().optional(),
      merchantDocument: z.string().optional(),
    })
    .nullish(),
  terminalInfo: z.looseObject({ model: z.string().optional() }).nullish(),
  traceKey: z.string().nullish(),
});
export type AgenteTefPinpadInitRequisicao = z.infer<typeof agenteTefPinpadInitRequisicao>;
export type AgenteTefPinpadInitResposta = z.infer<typeof agenteTefPinpadInitResposta>;

// POST /v2/charge/authorization — repetido a cada 1 s (até 120) até concluir.
export const agenteTefAutorizacaoRequisicao = z.object({
  amount: z.number().int().positive(), // centavos
  paymentType: z.enum(["Debit", "Credit"]).nullable(),
  installmentType: z.enum(["None", "Merchant", "Issuer"]),
  installmentNumber: z.number().int().min(1),
});
export const agenteTefAutorizacaoResposta = z.looseObject({
  success: z.boolean(),
  isApproved: z.boolean().optional(),
  status: z.string().optional(),
  charge: chargeAgenteTef.nullish(),
  errors: z.array(erroAgenteTef).optional(),
});
export type AgenteTefAutorizacaoRequisicao = z.infer<typeof agenteTefAutorizacaoRequisicao>;
export type AgenteTefAutorizacaoResposta = z.infer<typeof agenteTefAutorizacaoResposta>;

// GET /v2/charge/confirmation/{nsu} — NSU sem padding.
export const agenteTefConfirmacaoResposta = z.looseObject({
  confirmed: z.boolean().optional(),
  success: z.boolean().optional(),
  errors: z.array(erroAgenteTef).optional(),
});
export type AgenteTefConfirmacaoResposta = z.infer<typeof agenteTefConfirmacaoResposta>;

/** Resposta de cancelamento e de desfazimento (com polling). */
export const agenteTefCancelamentoResposta = z.looseObject({
  status: z.string().optional(), // "FINISHED" encerra
  canceled: z.boolean().optional(),
  charge: chargeAgenteTef.nullish(),
  errors: z.array(erroAgenteTef).optional(),
});
export type AgenteTefCancelamentoResposta = z.infer<typeof agenteTefCancelamentoResposta>;

// GET /v2/charge/cancelation/by-id/{nsu} — usa o mesmo formato.
// GET /v2/charge/reversal/by-nsu/{nsu} — desfazimento, mesmo formato.
export const agenteTefDesfazimentoResposta = agenteTefCancelamentoResposta;

// GET /v2/charge/by-nsu/{nsu9} — transação CRUA (sucesso ⇔ `nsu` presente).
export const agenteTefBuscaPorNsuResposta = chargeAgenteTef.extend({
  errors: z.array(erroAgenteTef).optional(),
  operatorMessage: z.string().optional(),
});
export type AgenteTefBuscaPorNsuResposta = z.infer<typeof agenteTefBuscaPorNsuResposta>;

// GET /v2/charge/pending?currentPage=1&pageSize=5
export const agenteTefPendentesRequisicao = z.object({
  currentPage: inteiroFlex.default(1),
  pageSize: inteiroFlex.default(5),
});
export const agenteTefPendentesResposta = z.looseObject({
  success: z.boolean(),
  charges: z.array(chargeAgenteTef),
  errors: z.array(erroAgenteTef).nullish(),
});
export type AgenteTefPendentesRequisicao = z.infer<typeof agenteTefPendentesRequisicao>;
export type AgenteTefPendentesResposta = z.infer<typeof agenteTefPendentesResposta>;

// GET /v2/pinpad/deactivation — corpo `null`; sucesso = `response.ok`.
export const agenteTefDesativacaoResposta = z.null();
export type AgenteTefDesativacaoResposta = z.infer<typeof agenteTefDesativacaoResposta>;

/** Código de erro do agente que significa "transação já cancelada". */
export const CODIGO_TEF_JA_CANCELADA = -1950;
