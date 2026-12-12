import type { ClienteConsulta } from "@easypdv/shared";
import type { ClienteSelecionado } from "../components/BuscaClienteDialog";

/** Os 8 filtros da tela legada, na mesma ordem. Só um é preenchido por vez. */
export const FILTROS_CLIENTE = [
  { campo: "palavra_chave", rotulo: "Palavra-chave", placeholder: "Ex.: SILVA" },
  { campo: "razao_social_ou_nome", rotulo: "Razão social ou nome", placeholder: "Nome/razão" },
  { campo: "cpf", rotulo: "CPF", placeholder: "Somente números" },
  { campo: "cnpj", rotulo: "CNPJ", placeholder: "Somente números" },
  { campo: "telefone", rotulo: "Telefone", placeholder: "(00) 00000-0000" },
  { campo: "codigo_cliente", rotulo: "Código do cliente", placeholder: "Ex.: 1-0001" },
  { campo: "placa_veiculo", rotulo: "Placa do veículo", placeholder: "ABC1D23" },
  { campo: "marca_modelo", rotulo: "Marca/modelo", placeholder: "Ex.: GOL" },
] as const;

export type CampoFiltro = (typeof FILTROS_CLIENTE)[number]["campo"];
export type FiltroCliente = { campo: CampoFiltro; valor: string } | null;

/** Telefone com máscara progressiva: (11) 9999-9999 ou (11) 99999-9999. */
export function formatarTelefone(valor: string): string {
  const d = valor.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : "";
  const corte = d.length <= 10 ? 6 : 7;
  const meio = d.slice(2, corte);
  const fim = d.slice(corte);
  return `(${d.slice(0, 2)}) ${meio}${fim ? `-${fim}` : ""}`;
}

export function formatarDocumento(doc: string): string {
  const d = (doc ?? "").replace(/\D/g, "");
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return doc ?? "";
}

export function formatarCep(cep: string): string {
  const d = (cep ?? "").replace(/\D/g, "");
  return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : (cep ?? "");
}

/** Valor digitado no filtro: telefone com máscara; demais em maiúsculas (como o legado). */
export const valorDoFiltro = (campo: CampoFiltro, valor: string) => (campo === "telefone" ? formatarTelefone(valor) : valor.toUpperCase());

/** Corpo de `POST /cliente/consultar`: todos os filtros, só um preenchido. */
export function corpoConsulta(filtro: FiltroCliente) {
  const corpo: Record<string, string> = { ativo: "S", excluido: "N" };
  for (const f of FILTROS_CLIENTE) corpo[f.campo] = "";
  if (filtro) corpo[filtro.campo] = filtro.valor.trim();
  return corpo;
}

export const filtroPreenchido = (filtro: FiltroCliente) => !!filtro && filtro.valor.trim() !== "";

export type TomStatus = "success" | "warning" | "destructive" | "muted";

/** Status de crédito do cliente (L/N/B/I). */
export function statusCredito(status?: string): { rotulo: string; tom: TomStatus } | null {
  switch (status) {
    case "L":
      return { rotulo: "Crédito liberado", tom: "success" };
    case "N":
      return { rotulo: "Crédito negativado", tom: "warning" };
    case "B":
      return { rotulo: "Cliente bloqueado", tom: "destructive" };
    case "I":
      return { rotulo: "Cliente inativo", tom: "muted" };
    default:
      return null;
  }
}

/** Linha da consulta → cliente entregue a quem abriu o diálogo. */
export function clienteSelecionado(c: ClienteConsulta): ClienteSelecionado {
  return {
    codigo: c.codigo_cliente,
    nome: c.razao_nome || c.fantasia_conjunta,
    documento: c.cnpj_cpf,
    telefone: c.fone1 || c.fone2 || c.fone3 || "",
    status_credito: c.status_credito,
    obs: c.obs,
  };
}
