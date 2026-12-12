/** Regras puras do cadastro de clientes (traduções banco ↔ legado e filtros da consulta). */
import type { ClienteConsultarRequisicao } from "@easypdv/shared";

export const MSG_CLIENTE = {
  documentoNaoEncontrado: "Cliente não encontrado.",
  telefoneNaoEncontrado: "Nenhum cliente encontrado para o telefone informado.",
  contaExcluida: "Conta bancária excluída com sucesso.",
  contaNaoEncontrada: (codigo: string) => `Conta bancária não encontrada: ${codigo}`,
  consultaOk: "",
} as const;

/** credit_status → status_credito do legado (L/N/B/I). */
export function letraStatusCredito(s: string): string {
  switch (s) {
    case "released":
      return "L";
    case "negative":
      return "N";
    case "blocked":
      return "B";
    case "inactive":
      return "I";
    default:
      return "";
  }
}

export const textoStatus = (status: string) => (status === "active" ? "ATIVO" : "INATIVO");
export const letraPessoa = (personType: string) => (personType === "company" ? "J" : "F");
export const tipoDocumento = (personType: string) => (personType === "company" ? "CNPJ" : "CPF");
export const soDigitos = (s: string) => s.replace(/\D/g, "");

/** "2021-03-10" → "10/03/2021". */
export function dataBr(iso: string | null): string {
  if (!iso) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/** Filtros normalizados do `/cliente/consultar` (o front manda um por vez, em MAIÚSCULAS). */
export interface FiltrosConsulta {
  ativo: boolean | null; // null = qualquer
  excluido: boolean | null;
  textoNome: string; // razao_social_ou_nome
  razaoSocial: string;
  nomeCliente: string;
  palavraChave: string;
  documento: string; // cpf ou cnpj, só dígitos
  codigoCliente: string;
  codigoInterno: string;
  telefone: string; // só dígitos
  /** Placa/marca-modelo: o PDV não tem cadastro de veículos — filtro preenchido = nenhum resultado. */
  semResultado: boolean;
}

export function filtrosDaConsulta(r: ClienteConsultarRequisicao): FiltrosConsulta {
  const t = (s: string) => s.trim();
  const flag = (s: string) => (s.toUpperCase() === "S" ? true : s.toUpperCase() === "N" ? false : null);
  const cpf = soDigitos(r.cpf);
  const cnpj = soDigitos(r.cnpj);
  return {
    ativo: flag(r.ativo),
    excluido: flag(r.excluido),
    textoNome: t(r.razao_social_ou_nome),
    razaoSocial: t(r.razao_social),
    nomeCliente: t(r.nome_cliente),
    palavraChave: t(r.palavra_chave),
    documento: cpf || cnpj,
    codigoCliente: t(r.codigo_cliente),
    codigoInterno: t(r.codigo_interno),
    telefone: soDigitos(r.telefone),
    semResultado: t(r.placa_veiculo) !== "" || t(r.marca_modelo) !== "" || ((r.cpf.trim() !== "" || r.cnpj.trim() !== "") && !(cpf || cnpj)),
  };
}

/** Escapa `%`/`_` para usar o texto do operador num `ilike` com curingas nas pontas. */
export function padraoContem(texto: string): string {
  return `%${texto.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
