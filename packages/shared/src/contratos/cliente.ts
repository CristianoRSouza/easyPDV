/**
 * Clientes (rotas.md §5): busca por documento, telefone e filtros, contas
 * bancárias (de cheque) do cliente e troca do cliente da venda.
 */
import { z } from "zod";
import {
  codigoPositivo,
  erroFamiliaB,
  erroFamiliaC,
  textoFlex,
} from "./comum";

const soDigitos = z
  .string()
  .trim()
  .transform((s) => s.replace(/\D/g, ""));

// GET /cliente/documento?doc=&tipo=CPF|CNPJ — família B.
export const clienteDocumentoRequisicao = z.object({
  doc: soDigitos.pipe(z.string().regex(/^(\d{11}|\d{14})$/, "Documento deve ter 11 ou 14 dígitos")),
  tipo: z
    .string()
    .trim()
    .transform((s) => s.toUpperCase())
    .pipe(z.enum(["CPF", "CNPJ"])),
});
export const clienteInfo = z.object({
  codigo_cliente: z.string(),
  nome_cliente: z.string(),
  endereco: z.string(),
  numero: z.string(),
  bairro: z.string(),
  complemento: z.string(),
  documento: z.string(),
  tipo_docto: z.string(),
  cep: z.string(),
  codigo_cidade: z.string(),
  cidade: z.string(),
  estado: z.string(),
});
/** Não encontrado → `data: {}` (objeto vazio, não null). */
export const clienteDocumentoResposta = z.object({
  success: z.boolean(),
  statusCode: z.number().int(),
  msgErro: z.string(),
  data: z.union([clienteInfo, z.strictObject({})]),
});
export const clienteDocumentoErro = erroFamiliaB;
export type ClienteDocumentoRequisicao = z.infer<typeof clienteDocumentoRequisicao>;
export type ClienteDocumentoRequisicaoEntrada = z.input<typeof clienteDocumentoRequisicao>;
export type ClienteInfo = z.infer<typeof clienteInfo>;
export type ClienteDocumentoResposta = z.infer<typeof clienteDocumentoResposta>;
export type ClienteDocumentoErro = z.infer<typeof clienteDocumentoErro>;

// GET /cliente/telefone?telefone= — família A (itens em camelCase).
export const clienteTelefoneRequisicao = z.object({
  telefone: soDigitos.pipe(z.string().min(10, "Telefone deve ter ao menos 10 dígitos")),
});
export const clienteTelefone = z.object({
  codigoCliente: z.string(),
  nome: z.string(),
  endereco: z.string(),
  numero: z.string(),
  bairro: z.string(),
  complemento: z.string(),
  codigoCidade: z.string(),
  cidade: z.string(),
  estado: z.string(),
});
export const clienteTelefoneResposta = z.object({
  success: z.literal(true),
  clientes: z.array(clienteTelefone),
});
/** `success:false` = não encontrado (lista vazia no front). */
export const clienteTelefoneErro = z.object({
  success: z.literal(false),
  erro: z.string().optional(),
  statuscode: z.number().int().optional(),
  msgerro: z.string().optional(),
});
export type ClienteTelefoneRequisicao = z.infer<typeof clienteTelefoneRequisicao>;
export type ClienteTelefoneRequisicaoEntrada = z.input<typeof clienteTelefoneRequisicao>;
export type ClienteTelefone = z.infer<typeof clienteTelefone>;
export type ClienteTelefoneResposta = z.infer<typeof clienteTelefoneResposta>;
export type ClienteTelefoneErro = z.infer<typeof clienteTelefoneErro>;

// POST /cliente/consultar — família B. Um filtro preenchido por vez.
const FILTROS_CONSULTA = [
  "razao_social_ou_nome",
  "razao_social",
  "nome_cliente",
  "palavra_chave",
  "cpf",
  "cnpj",
  "codigo_cliente",
  "codigo_interno",
  "placa_veiculo",
  "telefone",
  "marca_modelo",
] as const;
export const clienteConsultarRequisicao = z
  .object({
    ativo: z.string().default("S"),
    excluido: z.string().default("N"),
    razao_social_ou_nome: textoFlex.default(""),
    razao_social: textoFlex.default(""),
    nome_cliente: textoFlex.default(""),
    palavra_chave: textoFlex.default(""),
    cpf: textoFlex.default(""),
    cnpj: textoFlex.default(""),
    codigo_cliente: textoFlex.default(""),
    codigo_interno: textoFlex.default(""),
    placa_veiculo: textoFlex.default(""),
    telefone: textoFlex.default(""), // formatado "(11) 99999-9999"
    marca_modelo: textoFlex.default(""),
  })
  .refine((f) => FILTROS_CONSULTA.some((k) => f[k].trim() !== ""), {
    message: "Informe ao menos um filtro de busca",
  });
export const clienteConsulta = z.object({
  codigo_cliente: z.string(),
  fantasia_conjunta: z.string(),
  razao_nome: z.string(),
  cnpj_cpf: z.string(),
  ie_rg: z.string(),
  endereco: z.string(),
  end_numero: z.string(),
  bairro: z.string(),
  complemento: z.string().optional(),
  cidade: z.string(),
  estado: z.string(),
  cep: z.string(),
  fone1: z.string(),
  fone2: z.string(),
  fone3: z.string(),
  status_cliente: z.string(),
  ativo_inativo: z.string(), // "ATIVO" / ...
  // Lidos pelo front e não tipados no delphiApi:
  fisico_juridico: z.string().optional(), // "F" / "J"
  obs: z.string().optional(),
  credito: z.union([z.string(), z.number()]).optional(), // exibido como texto
  status_credito: z.string().optional(), // L / N / B / I
  cliente_desde: z.string().optional(),
  deconto_a_vista: z.number().optional(), // grafia do legado, sem "s"
  deconto_a_prazo: z.number().optional(),
});
export const clienteConsultarResposta = z.object({
  success: z.literal(true),
  statusCode: z.number().int(),
  msgErro: z.string().optional(),
  data: z.object({
    total: z.number().int(),
    clientes: z.array(clienteConsulta),
  }),
});
/** O front só lê `error`. */
export const clienteConsultarErro = z.object({
  success: z.literal(false),
  statusCode: z.number().int().optional(),
  msgErro: z.string().optional(),
  error: z.string().optional(),
});
export type ClienteConsultarRequisicao = z.infer<typeof clienteConsultarRequisicao>;
export type ClienteConsultarRequisicaoEntrada = z.input<typeof clienteConsultarRequisicao>;
export type ClienteConsulta = z.infer<typeof clienteConsulta>;
export type ClienteConsultarResposta = z.infer<typeof clienteConsultarResposta>;
export type ClienteConsultarErro = z.infer<typeof clienteConsultarErro>;

// GET /cliente/contasbancarias?codigo_cliente= — família D. Sem contas → [].
export const clienteContasBancariasRequisicao = z.object({
  codigo_cliente: textoFlex.pipe(z.string().trim().min(1, "Cliente não informado")),
});
export const contaBancariaCliente = z.object({
  codigo_contabanco: z.number().int(),
  str_codigoconta: z.string().optional(),
  str_agencia: z.string(),
  str_agencia_digito: z.string(),
  str_conta: z.string(),
  str_conta_digito: z.string(),
  str_codigobanco: z.string(),
  str_nomebanco: z.string(),
  str_comp: z.string(), // default "018"
  str_c1: z.string(),
});
export const clienteContasBancariasResposta = z.array(contaBancariaCliente);
export type ClienteContasBancariasRequisicao = z.infer<typeof clienteContasBancariasRequisicao>;
export type ClienteContasBancariasRequisicaoEntrada = z.input<typeof clienteContasBancariasRequisicao>;
export type ContaBancariaCliente = z.infer<typeof contaBancariaCliente>;
export type ClienteContasBancariasResposta = z.infer<typeof clienteContasBancariasResposta>;

// POST /cliente/contabancaria/delete — família C. Chave em MAIÚSCULAS.
export const clienteContaBancariaDeleteRequisicao = z.object({
  STR_CODIGOCONTA: textoFlex.pipe(z.string().trim().min(1, "Conta não informada")),
});
export const clienteContaBancariaDeleteResposta = z.object({
  success: z.literal(true),
  statuscode: z.number().int(),
  msgerro: z.string(),
});
export const clienteContaBancariaDeleteErro = erroFamiliaC;
export type ClienteContaBancariaDeleteRequisicao = z.infer<typeof clienteContaBancariaDeleteRequisicao>;
export type ClienteContaBancariaDeleteRequisicaoEntrada = z.input<typeof clienteContaBancariaDeleteRequisicao>;
export type ClienteContaBancariaDeleteResposta = z.infer<typeof clienteContaBancariaDeleteResposta>;
export type ClienteContaBancariaDeleteErro = z.infer<typeof clienteContaBancariaDeleteErro>;

// POST /venda/cliente/atualizar — família B. Recusa (409) se já houver pagamento.
export const vendaClienteAtualizarRequisicao = z.object({
  n_controlecaixa: codigoPositivo,
  n_codigocupom: codigoPositivo,
  codigo_cliente: textoFlex.pipe(z.string().trim().min(1, "Cliente não informado")),
});
export const vendaClienteAtualizarResposta = z.object({
  success: z.literal(true),
  statusCode: z.number().int(),
  msgErro: z.string(),
  data: z.object({
    mensagem: z.string(),
    n_controlecaixa: z.number().int(),
    n_codigocupom: z.number().int(),
    codigo_cliente: z.string(),
  }),
});
export const vendaClienteAtualizarErro = erroFamiliaB.extend({ data: z.null().optional() });
export type VendaClienteAtualizarRequisicao = z.infer<typeof vendaClienteAtualizarRequisicao>;
export type VendaClienteAtualizarRequisicaoEntrada = z.input<typeof vendaClienteAtualizarRequisicao>;
export type VendaClienteAtualizarResposta = z.infer<typeof vendaClienteAtualizarResposta>;
export type VendaClienteAtualizarErro = z.infer<typeof vendaClienteAtualizarErro>;
