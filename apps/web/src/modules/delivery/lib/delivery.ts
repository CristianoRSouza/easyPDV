import type { BlocoDeliveryAdd } from "@/modules/pagamentos/api/tipos";
import { paraReais } from "@/modules/pagamentos/lib/centavos";

/** inserindo = cliente/endereço novo; selecionado = existente sem mudança; editando = altera o cadastro. */
export type StatusEndereco = "inserindo" | "selecionado" | "editando";

export const STATUS_CLIENTE: Record<StatusEndereco, "INSERT" | "EDIT" | "BROWSE"> = {
  inserindo: "INSERT",
  editando: "EDIT",
  selecionado: "BROWSE",
};

export interface FormaEntrega {
  codigo: string;
  descricao: string;
  permiteTroco: boolean;
}

/** Formas de pagamento na entrega: fixas no legado (só o dinheiro tem troco). */
export const FORMAS_ENTREGA: readonly FormaEntrega[] = [
  { codigo: "1", descricao: "Dinheiro", permiteTroco: true },
  { codigo: "2", descricao: "Cartão de Crédito", permiteTroco: false },
  { codigo: "3", descricao: "Cartão de Débito", permiteTroco: false },
  { codigo: "4", descricao: "PIX", permiteTroco: false },
];

export interface EnderecoDelivery {
  codigoCliente: string;
  nome: string;
  endereco: string;
  numero: string;
  bairro: string;
  complemento: string;
  uf: string;
  cidade: string;
  codigoCidade: string;
}

export const ENDERECO_VAZIO: EnderecoDelivery = {
  codigoCliente: "",
  nome: "",
  endereco: "",
  numero: "",
  bairro: "",
  complemento: "",
  uf: "",
  cidade: "",
  codigoCidade: "",
};

export interface EntregaDelivery {
  taxaCentavos: number;
  forma: FormaEntrega | null;
  valorPagoCentavos: number;
  /** Código do motoboy ("" = nenhum). */
  motoboy: string;
}

export const ENTREGA_VAZIA: EntregaDelivery = { taxaCentavos: 0, forma: null, valorPagoCentavos: 0, motoboy: "" };

export const somenteDigitos = (s: string) => s.replace(/\D/g, "");

/** Máscara do legado: (11) 2345-6789 / (11) 92345-6789. */
export function formatarTelefone(valor: string): string {
  const n = somenteDigitos(valor).slice(0, 11);
  if (n.length === 0) return "";
  if (n.length <= 2) return `(${n}`;
  if (n.length <= 6) return `(${n.slice(0, 2)}) ${n.slice(2)}`;
  if (n.length <= 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
  return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
}

export const telefoneValido = (telefone: string) => somenteDigitos(telefone).length >= 10;

/** Campos obrigatórios do endereço (nome, endereço, número, bairro). Devolve os que faltam. */
export function camposEnderecoFaltando(e: EnderecoDelivery): string[] {
  const faltando: string[] = [];
  if (!e.nome.trim()) faltando.push("Nome");
  if (!e.endereco.trim()) faltando.push("Endereço");
  if (!e.numero.trim()) faltando.push("Número");
  if (!e.bairro.trim()) faltando.push("Bairro");
  return faltando;
}

export const totalComTaxaCentavos = (valorCentavos: number, entrega: EntregaDelivery) => valorCentavos + entrega.taxaCentavos;

/** Troco a levar: só no dinheiro e só se o valor pago foi informado. */
export function trocoEntregaCentavos(valorCentavos: number, entrega: EntregaDelivery): number {
  if (!entrega.forma?.permiteTroco || entrega.valorPagoCentavos <= 0) return 0;
  return Math.max(0, entrega.valorPagoCentavos - totalComTaxaCentavos(valorCentavos, entrega));
}

/** Validação do passo Entrega: no dinheiro, o valor pago (se informado) cobre valor + taxa. */
export function erroEntrega(valorCentavos: number, entrega: EntregaDelivery): string | null {
  if (entrega.forma?.permiteTroco && entrega.valorPagoCentavos > 0) {
    const total = totalComTaxaCentavos(valorCentavos, entrega);
    if (entrega.valorPagoCentavos < total) {
      return `O valor a pagar deve ser maior ou igual a R$ ${(total / 100).toFixed(2).replace(".", ",")}`;
    }
  }
  return null;
}

export interface DadosMontagemDelivery {
  valorCentavos: number;
  telefone: string;
  endereco: EnderecoDelivery;
  status: StatusEndereco;
  entrega: EntregaDelivery;
  observacao: string;
  codigoLoja: number;
}

/**
 * Bloco `delivery` do `/venda/formapagto/add`. Diferença em relação ao legado: valor pago e
 * troco só vão quando a forma na entrega é dinheiro (o legado mandava o valor pago digitado
 * antes de trocar a forma para cartão/PIX).
 */
export function montarBlocoDelivery(d: DadosMontagemDelivery): BlocoDeliveryAdd {
  const comTroco = !!d.entrega.forma?.permiteTroco;
  return {
    FoiInformado: true,
    Observacao: d.observacao.trim(),
    FormaPagtoTexto: (d.entrega.forma?.descricao ?? "").toUpperCase(),
    ValorParaTroco: paraReais(trocoEntregaCentavos(d.valorCentavos, d.entrega)),
    TaxaEntrega: paraReais(d.entrega.taxaCentavos),
    ValorPago: comTroco ? paraReais(d.entrega.valorPagoCentavos) : 0,
    CodigoMotoboy: Number.parseInt(d.entrega.motoboy, 10) || 0,
    StatusCliente: STATUS_CLIENTE[d.status],
    CodigoCliente: d.endereco.codigoCliente,
    NomeCliente: d.endereco.nome.trim(),
    CodigoCidade: d.endereco.codigoCidade,
    Endereco: d.endereco.endereco.trim(),
    Bairro: d.endereco.bairro.trim(),
    Complemento: d.endereco.complemento.trim(),
    Telefone: somenteDigitos(d.telefone),
    NumeroEndereco: d.endereco.numero.trim(),
    CodigoLoja: d.codigoLoja,
  };
}

export type PassoDelivery = "valor" | "telefone" | "cliente" | "endereco" | "entrega" | "observacao";

/** Sequência de passos; "cliente" só aparece quando o telefone achou mais de um cadastro. */
export function passosDelivery(comSelecaoCliente: boolean): PassoDelivery[] {
  return comSelecaoCliente
    ? ["valor", "telefone", "cliente", "endereco", "entrega", "observacao"]
    : ["valor", "telefone", "endereco", "entrega", "observacao"];
}

export const ROTULO_PASSO: Record<PassoDelivery, string> = {
  valor: "Valor",
  telefone: "Telefone",
  cliente: "Cliente",
  endereco: "Endereço",
  entrega: "Entrega",
  observacao: "Obs",
};
