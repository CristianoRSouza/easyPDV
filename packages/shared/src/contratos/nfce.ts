/**
 * NFC-e (rotas.md §10). Família B (camelCase: `statusCode`, `msgErro`).
 *
 * Atenção ao pé da letra (decisoes.md item 5):
 *  - `POST /nfce/emitir` usa `cod_terminal`; as demais usam `codigo_terminal`.
 *  - `data.msg === "NFC-e emitida com sucesso."` abre o diálogo de sucesso.
 *  - `icms_total_nota` é STRING com vírgula decimal ("1,23").
 *  - `statusCode: 403` no corpo de `/nfce/verificar` = certificado vencido.
 *  - Os erros leem `erro` (emitir, imprimir) e `error` (cancelar).
 */
import { z } from "zod";
import {
  codigoPositivo,
  erroFamiliaB,
  inteiroFlex,
  textoFlex,
} from "./comum";

export const MSG_NFCE_EMITIDA = "NFC-e emitida com sucesso." as const;

export const TIPOS_IMPRESSAO = ["completa", "resumida", "email", "nenhuma"] as const;
/** O formulário do legado usa "sem"; a API trata como "nenhuma". */
export const tipoImpressao = z
  .enum([...TIPOS_IMPRESSAO, "sem"])
  .transform((v) => (v === "sem" ? "nenhuma" : v));

const ncm8 = textoFlex
  .transform((s) => s.replace(/\D/g, ""))
  .pipe(z.string().regex(/^\d{8}$/, "NCM deve ter 8 dígitos"));

const chaveVenda = {
  n_controlecaixa: codigoPositivo,
  n_codigocupom: codigoPositivo,
  codigo_loja: inteiroFlex,
  codigo_terminal: inteiroFlex,
};

// POST /nfce/verificar
export const nfceVerificarRequisicao = z.object(chaveVenda);
export const nfceVerificarResposta = z.object({
  success: z.literal(true),
  statusCode: z.number().int(),
  msgErro: z.string(),
  data: z.object({
    ja_emitida: z.boolean(),
    n_controlecaixa: z.number().int(),
    n_codigocupom: z.number().int(),
    destinatario: z.string().optional(),
    numero_nfce: z.string().optional(),
    chave_acesso: z.string().regex(/^\d{44}$/).optional(),
    datahora_emissao: z.string().optional(), // ISO, passado a new Date()
    tempo_desde_emissao: z.string().optional(), // texto pronto
    minutos_desde_emissao: z.number().optional(),
    data_emissao: z.string().optional(),
    modelo: z.string().optional(),
    serie: z.string().optional(),
    total_nota: z.number().optional(),
    cstat: z.string().optional(),
    alerta_certificado: z.string().optional(),
  }),
});
/** `statusCode: 403` = "Certificado Digital Vencido" (HTTP 403, nunca 401). */
export const nfceVerificarErro = erroFamiliaB;
export type NfceVerificarRequisicao = z.infer<typeof nfceVerificarRequisicao>;
export type NfceVerificarRequisicaoEntrada = z.input<typeof nfceVerificarRequisicao>;
export type NfceVerificarResposta = z.infer<typeof nfceVerificarResposta>;
export type NfceVerificarErro = z.infer<typeof nfceVerificarErro>;

// POST /nfce/validar-ncm — o front NÃO checa `success`: `data` vem sempre.
export const nfceValidarNcmRequisicao = z.object({
  ...chaveVenda,
  n_controleorcamento: inteiroFlex.default(0),
  n_codigoorcamento: inteiroFlex.default(0),
});
export const itemPendenteNcm = z.object({
  n_codigoproduto: z.number().int(),
  str_codigoproduto: z.string(),
  str_descricao: z.string(),
  str_ncm: z.string(),
  n_totalitem: z.number(),
  n_controlecaixa: z.number().int(),
  n_codigocupom: z.number().int(),
  n_controleorcamento: z.number().int(),
  n_codigoorcamento: z.number().int(),
  n_itemproduto: z.number().int(),
});
export const dadosValidarNcm = z.object({
  n_controlecaixa: z.number().int(),
  n_codigocupom: z.number().int(),
  n_controleorcamento: z.number().int(),
  n_codigoorcamento: z.number().int(),
  tem_pendencias: z.boolean(),
  total_itens_pendentes: z.number().int(),
  itens: z.array(itemPendenteNcm),
});
export const nfceValidarNcmResposta = z.object({
  success: z.literal(true),
  statusCode: z.number().int(),
  msgErro: z.string(),
  data: dadosValidarNcm,
});
/** Mesmo no erro `data` precisa vir (sem ele o front cai no catch genérico). */
export const nfceValidarNcmErro = erroFamiliaB.extend({ data: dadosValidarNcm });
export type ItemPendenteNcm = z.infer<typeof itemPendenteNcm>;
export type NfceValidarNcmRequisicao = z.infer<typeof nfceValidarNcmRequisicao>;
export type NfceValidarNcmRequisicaoEntrada = z.input<typeof nfceValidarNcmRequisicao>;
export type NfceValidarNcmResposta = z.infer<typeof nfceValidarNcmResposta>;
export type NfceValidarNcmErro = z.infer<typeof nfceValidarNcmErro>;

// POST /nfce/validar-ncm-cadastro — `{ ncm: "<8 dígitos>" }`.
export const nfceValidarNcmCadastroRequisicao = z.object({ ncm: ncm8 });
export const nfceValidarNcmCadastroResposta = z.object({
  success: z.literal(true),
  statusCode: z.number().int().optional(),
  status: z.number().int().optional(),
  msgErro: z.string().optional(),
  msg: z.string().optional(),
  data: z.object({
    ncm_informado: z.string(),
    ncm_formatado: z.string(), // "9999.99.99"
    existe_no_cadastro: z.boolean(),
    ativo: z.boolean(), // válido ⇔ ativo === true
    vigencia_fim: z.string().nullish(),
    mensagem: z.string(),
  }),
});
/** Erro lido como `msg || msgErro`. */
export const nfceValidarNcmCadastroErro = z.object({
  success: z.literal(false),
  statusCode: z.number().int().optional(),
  status: z.number().int().optional(),
  msgErro: z.string().optional(),
  msg: z.string().optional(),
});
export type NfceValidarNcmCadastroRequisicao = z.infer<typeof nfceValidarNcmCadastroRequisicao>;
export type NfceValidarNcmCadastroRequisicaoEntrada = z.input<typeof nfceValidarNcmCadastroRequisicao>;
export type NfceValidarNcmCadastroResposta = z.infer<typeof nfceValidarNcmCadastroResposta>;
export type NfceValidarNcmCadastroErro = z.infer<typeof nfceValidarNcmCadastroErro>;

// POST /nfce/corrigir-ncm — atualiza o NCM no cadastro e no item do cupom.
export const nfceCorrigirNcmRequisicao = z.object({
  itens: z
    .array(
      z.object({
        n_codigoproduto: codigoPositivo,
        ncm: ncm8,
        n_controlecaixa: inteiroFlex,
        n_codigocupom: inteiroFlex,
        n_itemproduto: inteiroFlex,
        n_controleorcamento: inteiroFlex.default(0),
        n_codigoorcamento: inteiroFlex.default(0),
        n_itemorcamento: inteiroFlex.default(0),
      }),
    )
    .min(1, "Nenhum item para corrigir"),
});
const dadosCorrigirNcm = z.object({
  itens_recebidos: z.number().int(),
  itens_atualizados: z.number().int(),
  itens_com_erro: z.number().int(),
  erros: z
    .array(
      z.object({
        index: z.number().int(),
        n_codigoproduto: z.number().int(),
        erro: z.string(),
      }),
    )
    .optional(),
});
export const nfceCorrigirNcmResposta = z.object({
  success: z.literal(true),
  statusCode: z.number().int().optional(),
  msgErro: z.string().optional(),
  data: dadosCorrigirNcm,
});
/** Erro lido como `erro || msgErro`; pode trazer `data` com os erros por item. */
export const nfceCorrigirNcmErro = z.object({
  success: z.literal(false),
  statusCode: z.number().int().optional(),
  msgErro: z.string().optional(),
  erro: z.string().optional(),
  data: dadosCorrigirNcm.optional(),
});
export type NfceCorrigirNcmRequisicao = z.infer<typeof nfceCorrigirNcmRequisicao>;
export type NfceCorrigirNcmRequisicaoEntrada = z.input<typeof nfceCorrigirNcmRequisicao>;
export type NfceCorrigirNcmResposta = z.infer<typeof nfceCorrigirNcmResposta>;
export type NfceCorrigirNcmErro = z.infer<typeof nfceCorrigirNcmErro>;

// POST /nfce/emitir — timeout de 60 s no front; reenvio não pode duplicar a nota.
// Também finaliza a venda se estiver aberta e paga (decisoes.md item 1).
export const nfceEmitirRequisicao = z.object({
  n_controlecaixa: codigoPositivo,
  n_codigocupom: codigoPositivo,
  /** ATENÇÃO: `cod_terminal` aqui (as outras rotas usam `codigo_terminal`). */
  cod_terminal: inteiroFlex,
  codigo_loja: inteiroFlex,
  tipo_impressao: tipoImpressao.default("completa"),
  fp_cupom_especial: inteiroFlex.default(0),
  // Opcionais, só quando preenchidos no formulário:
  email: z.string().trim().optional(),
  documento: textoFlex.optional(),
  nome_cliente: z.string().optional(),
  incluir_endereco_entrega: z.boolean().optional(),
  endereco: z.string().optional(),
  numero: textoFlex.optional(),
  complemento: z.string().optional(),
  bairro: z.string().optional(),
  cidade: z.string().optional(),
  uf: z.string().optional(),
  cep: textoFlex.optional(),
  cod_cidade: textoFlex.optional(),
});
export const nfceEmitirResposta = z.object({
  success: z.literal(true),
  statusCode: z.number().int().optional(),
  msgErro: z.string().optional(),
  data: z.object({
    n_controlecaixa: z.number().int(),
    n_codigocupom: z.number().int(),
    msg: z.string(), // MSG_NFCE_EMITIDA no sucesso
    tipo_impressao: z.string().optional(),
    documento: z.string().optional(),
    numero_nfe: z.string().optional(),
    /** STRING com vírgula decimal: o front faz `.replace(',', '.')`. */
    icms_total_nota: z
      .string()
      .regex(/^-?\d+(,\d+)?$/, "icms_total_nota deve usar vírgula decimal")
      .optional(),
  }),
});
/** Erro lido como `msgErro || erro`. O front sintetiza 408 em timeout. */
export const nfceEmitirErro = z.object({
  success: z.literal(false),
  statusCode: z.number().int().optional(),
  msgErro: z.string().optional(),
  erro: z.string().optional(),
});
export type NfceEmitirRequisicao = z.infer<typeof nfceEmitirRequisicao>;
export type NfceEmitirRequisicaoEntrada = z.input<typeof nfceEmitirRequisicao>;
export type NfceEmitirResposta = z.infer<typeof nfceEmitirResposta>;
export type NfceEmitirErro = z.infer<typeof nfceEmitirErro>;

// POST /nfce/imprimir
export const nfceImprimirRequisicao = z.object({
  ...chaveVenda,
  tipo_impressao: tipoImpressao.default("completa"),
});
export const nfceImprimirResposta = z.object({
  success: z.literal(true),
  statusCode: z.number().int().optional(),
  msgErro: z.string().optional(),
  data: z.object({
    n_controlecaixa: z.number().int(),
    n_codigocupom: z.number().int(),
    msg: z.string(),
    tipo_impressao: z.string().optional(),
  }),
});
export const nfceImprimirErro = nfceEmitirErro;
export type NfceImprimirRequisicao = z.infer<typeof nfceImprimirRequisicao>;
export type NfceImprimirRequisicaoEntrada = z.input<typeof nfceImprimirRequisicao>;
export type NfceImprimirResposta = z.infer<typeof nfceImprimirResposta>;
export type NfceImprimirErro = z.infer<typeof nfceImprimirErro>;

// POST /nfce/cancelar — não envia chave de acesso; o servidor acha pela venda.
export const nfceCancelarRequisicao = z.object({
  ...chaveVenda,
  justificativa: z
    .string()
    .trim()
    .min(15, "Justificativa deve ter ao menos 15 caracteres")
    .max(255, "Justificativa deve ter no máximo 255 caracteres"),
});
export const nfceCancelarResposta = z.object({
  success: z.literal(true),
  statusCode: z.number().int().optional(),
  msgErro: z.string().optional(),
  data: z.object({
    n_controlecaixa: z.number().int(),
    n_codigocupom: z.number().int(),
    msg: z.string(),
  }),
});
/** Aqui o front lê `msgErro || error` (`error`, não `erro`). */
export const nfceCancelarErro = z.object({
  success: z.literal(false),
  statusCode: z.number().int().optional(),
  msgErro: z.string().optional(),
  error: z.string().optional(),
});
export type NfceCancelarRequisicao = z.infer<typeof nfceCancelarRequisicao>;
export type NfceCancelarRequisicaoEntrada = z.input<typeof nfceCancelarRequisicao>;
export type NfceCancelarResposta = z.infer<typeof nfceCancelarResposta>;
export type NfceCancelarErro = z.infer<typeof nfceCancelarErro>;
