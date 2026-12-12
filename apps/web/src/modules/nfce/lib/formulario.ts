import type { DadosFormularioNfce } from "../api/nfce-api";
import { emailValido, erroDocumento, soDigitos } from "./documento";

export type TipoImpressaoForm = "completa" | "resumida" | "email" | "sem";

/** Atalhos do diálogo de emissão (iguais ao legado). */
export const ATALHO_TIPO_IMPRESSAO: Record<string, TipoImpressaoForm> = {
  F2: "completa",
  F3: "resumida",
  F4: "email",
  F6: "sem",
};

export interface FormularioNfce {
  cpfCnpj: string;
  email: string;
  nomeCliente: string;
  incluirEndereco: boolean;
  endereco: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  codCidade: string;
  uf: string;
  cep: string;
}

export const FORMULARIO_VAZIO: FormularioNfce = {
  cpfCnpj: "",
  email: "",
  nomeCliente: "",
  incluirEndereco: false,
  endereco: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  codCidade: "",
  uf: "",
  cep: "",
};

/** Validação antes de emitir: documento (se informado) e e-mail (obrigatório no tipo "email"). */
export function erroFormulario(f: FormularioNfce, tipo: TipoImpressaoForm): string | null {
  const doc = erroDocumento(f.cpfCnpj);
  if (doc) return doc;
  const email = f.email.trim();
  if (email && !emailValido(email)) return "E-mail inválido.";
  if (tipo === "email" && !email) return "Informe o e-mail para envio da NFC-e.";
  return null;
}

/**
 * Corpo opcional do `/nfce/emitir`: só os campos preenchidos (documento e CEP só dígitos,
 * "sem" → "nenhuma"). O endereço só vai com "incluir endereço" marcado, como no legado.
 */
export function montarDadosFormulario(f: FormularioNfce, tipo: TipoImpressaoForm): DadosFormularioNfce {
  const dados: DadosFormularioNfce = { tipo_impressao: tipo === "sem" ? "nenhuma" : tipo };
  const email = f.email.trim();
  if (email) dados.email = email;
  const doc = soDigitos(f.cpfCnpj);
  if (doc) dados.documento = doc;
  const nome = f.nomeCliente.trim();
  if (nome) dados.nome_cliente = nome;
  if (f.incluirEndereco) {
    dados.incluir_endereco_entrega = true;
    dados.endereco = f.endereco.trim();
    dados.numero = f.numero.trim();
    dados.complemento = f.complemento.trim();
    dados.bairro = f.bairro.trim();
    dados.cidade = f.cidade.trim();
    dados.uf = f.uf.trim();
    dados.cep = soDigitos(f.cep);
    dados.cod_cidade = f.codCidade.trim();
  }
  return dados;
}

export const JUSTIFICATIVA_MIN = 15;
export const JUSTIFICATIVA_MAX = 255;

/** Justificativa do cancelamento: 15..255 caracteres (sem contar espaços das pontas). */
export function erroJustificativa(texto: string): string | null {
  const n = texto.trim().length;
  if (n < JUSTIFICATIVA_MIN) return `A justificativa deve ter ao menos ${JUSTIFICATIVA_MIN} caracteres.`;
  if (n > JUSTIFICATIVA_MAX) return `A justificativa deve ter no máximo ${JUSTIFICATIVA_MAX} caracteres.`;
  return null;
}

/** "35251212345678000190650010000001231000001234" → blocos de 4 dígitos. */
export const formatarChaveAcesso = (chave: string) => chave.match(/.{1,4}/g)?.join(" ") ?? chave;
