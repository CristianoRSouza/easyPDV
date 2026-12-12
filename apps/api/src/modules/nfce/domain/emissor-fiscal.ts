/**
 * Porta do emissor fiscal da NFC-e (decisoes.md, "Hardware e fiscal"). O adaptador padrão é o
 * simulado (`infrastructure/emissor-fiscal-simulado.ts`); o real (ACBr ou SEFAZ direto, com
 * certificado A1) implementa esta mesma interface.
 */

export const EMISSOR_FISCAL = Symbol("EMISSOR_FISCAL");

export type AmbienteNfce = "production" | "homologation";

export interface EmitenteNfce {
  cnpj: string;
  inscricaoEstadual: string | null;
  razaoSocial: string;
  nomeFantasia: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  codigoMunicipio: number;
  municipio: string;
  uf: string;
  /** Código IBGE da UF (cUF). */
  cUF: number;
  cep: string | null;
  telefone: string | null;
}

export interface DestinatarioNfce {
  /** CPF (11) ou CNPJ (14), só dígitos. */
  documento: string | null;
  nome: string | null;
  email: string | null;
  endereco: {
    logradouro: string;
    numero: string;
    complemento: string | null;
    bairro: string;
    codigoMunicipio: number | null;
    municipio: string;
    uf: string;
    cep: string | null;
  } | null;
}

/** Item com os valores fiscais já calculados (centavos). */
export interface ItemNfce {
  nItem: number;
  codigo: string;
  descricao: string;
  ncm: string;
  cfop: string;
  unidade: string;
  quantidade: number;
  valorUnitarioCentavos: number;
  vProd: number;
  vDesc: number;
  vOutro: number;
  vFrete: number;
  vBC: number;
  pICMSBp: number;
  vICMS: number;
}

export interface PagamentoNfce {
  /** tPag de 2 dígitos ("01" dinheiro, "17" PIX...). */
  tPag: string;
  descricao: string;
  valorCentavos: number;
}

export interface NfceParaEmitir {
  ambiente: AmbienteNfce;
  modelo: 65;
  serie: number;
  numero: number;
  emitidaEm: Date;
  emitente: EmitenteNfce;
  destinatario: DestinatarioNfce | null;
  itens: ItemNfce[];
  totais: { vProd: number; vDesc: number; vOutro: number; vFrete: number; vBC: number; vICMS: number; vNF: number };
  pagamentos: PagamentoNfce[];
  trocoCentavos: number;
  informacoesComplementares: string | null;
}

export interface ResultadoEmissao {
  autorizada: boolean;
  chaveAcesso: string;
  ambiente: AmbienteNfce;
  simulada: boolean;
  /** cStat da SEFAZ (100 = autorizado o uso). */
  cStat: number;
  xMotivo: string;
  protocolo: string | null;
  autorizadaEm: Date | null;
  /** procNFe (ou a NFe enviada, se rejeitada). */
  xml: string;
  /** URL de consulta pública (QR Code do DANFE). */
  urlConsulta: string;
}

export interface PedidoCancelamento {
  chaveAcesso: string;
  protocoloAutorizacao: string;
  justificativa: string;
  cnpj: string;
  cUF: number;
  ambiente: AmbienteNfce;
  solicitadoEm: Date;
}

export interface ResultadoCancelamento {
  registrado: boolean;
  /** 135 = evento registrado e vinculado à NF-e. */
  cStat: number;
  xMotivo: string;
  protocolo: string | null;
  registradoEm: Date | null;
  xml: string;
}

export interface EmissorFiscal {
  emitir(nfce: NfceParaEmitir): Promise<ResultadoEmissao>;
  cancelar(pedido: PedidoCancelamento): Promise<ResultadoCancelamento>;
}
