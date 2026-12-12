/**
 * DANFE NFC-e em texto (bobina de 48 colunas), para a porta `Impressora`. Função pura.
 *
 * - "completa": cabeçalho do emitente, itens detalhados, totais, pagamentos, consumidor, chave,
 *   protocolo e consulta (Divisões I a VIII do Manual do DANFE NFC-e).
 * - "resumida": tudo menos a lista de itens (DANFE NFC-e resumido, permitido pela legislação).
 */
import { formatarReais } from "./calculos-fiscais";
import type { AmbienteNfce, EmitenteNfce } from "./emissor-fiscal";
import { dataHoraBr } from "./regras";

export const LARGURA_BOBINA = 48;

export interface DadosDanfe {
  emitente: EmitenteNfce;
  numero: number;
  serie: number;
  chaveAcesso: string;
  protocolo: string | null;
  autorizadaEm: Date | null;
  emitidaEm: Date;
  ambiente: AmbienteNfce;
  simulada: boolean;
  cancelada: boolean;
  urlConsulta: string;
  itens: Array<{ codigo: string; descricao: string; quantidade: number; unidade: string; valorUnitarioCentavos: number; totalCentavos: number }>;
  totais: { vProd: number; vDesc: number; vOutro: number; vFrete: number; vNF: number; vICMS: number };
  pagamentos: Array<{ descricao: string; valorCentavos: number }>;
  trocoCentavos: number;
  destinatario: { documento: string | null; nome: string | null } | null;
}

const linha = (c = "-") => c.repeat(LARGURA_BOBINA);

function centro(texto: string): string {
  const t = texto.slice(0, LARGURA_BOBINA);
  const esq = Math.floor((LARGURA_BOBINA - t.length) / 2);
  return " ".repeat(esq) + t;
}

/** Texto à esquerda e valor à direita na mesma linha. */
function par(esq: string, dir: string): string {
  const espaco = LARGURA_BOBINA - dir.length - 1;
  const e = esq.length > espaco ? esq.slice(0, espaco) : esq;
  return e + " ".repeat(LARGURA_BOBINA - e.length - dir.length) + dir;
}

/** Quebra o texto em linhas de até `largura` caracteres. */
function quebrar(texto: string, largura = LARGURA_BOBINA): string[] {
  const out: string[] = [];
  for (let i = 0; i < texto.length; i += largura) out.push(texto.slice(i, i + largura));
  return out.length ? out : [""];
}

function quantidadeTexto(q: number): string {
  return Number.isInteger(q) ? String(q) : q.toFixed(3).replace(".", ",");
}

function valor(c: number): string {
  return formatarReais(c).replace("R$ ", "");
}

function documentoFormatado(doc: string): string {
  if (doc.length === 11) return `${doc.slice(0, 3)}.${doc.slice(3, 6)}.${doc.slice(6, 9)}-${doc.slice(9)}`;
  if (doc.length === 14) return `${doc.slice(0, 2)}.${doc.slice(2, 5)}.${doc.slice(5, 8)}/${doc.slice(8, 12)}-${doc.slice(12)}`;
  return doc;
}

export function montarDanfeNfce(d: DadosDanfe, modo: "completa" | "resumida"): string[] {
  const l: string[] = [];
  const e = d.emitente;

  // Divisão I — emitente
  l.push(centro(e.razaoSocial));
  if (e.nomeFantasia) l.push(centro(e.nomeFantasia));
  l.push(centro(`CNPJ: ${documentoFormatado(e.cnpj)}${e.inscricaoEstadual ? `  IE: ${e.inscricaoEstadual}` : ""}`));
  const endereco = [e.logradouro, e.numero, e.complemento, e.bairro].filter(Boolean).join(", ");
  if (endereco) quebrar(endereco).forEach((x) => l.push(centro(x)));
  l.push(centro(`${e.municipio} - ${e.uf}`));
  l.push(linha("="));
  l.push(centro("DANFE NFC-e - Documento Auxiliar"));
  l.push(centro("da Nota Fiscal de Consumidor Eletronica"));
  if (modo === "resumida") l.push(centro("(DANFE NFC-e resumido)"));
  l.push(linha());

  // Divisão II — itens (só na completa)
  if (modo === "completa") {
    l.push("#   CODIGO   DESCRICAO");
    l.push(par("    QTD UN x VL UNIT", "VL TOTAL"));
    d.itens.forEach((it, i) => {
      const cab = `${String(i + 1).padStart(3, "0")} ${it.codigo} ${it.descricao}`;
      quebrar(cab).forEach((x) => l.push(x));
      l.push(par(`    ${quantidadeTexto(it.quantidade)} ${it.unidade} x ${valor(it.valorUnitarioCentavos)}`, valor(it.totalCentavos)));
    });
    l.push(linha());
  }

  // Divisão III — totais
  l.push(par("QTD. TOTAL DE ITENS", String(d.itens.length)));
  l.push(par("VALOR TOTAL R$", valor(d.totais.vProd)));
  if (d.totais.vDesc) l.push(par("DESCONTOS R$", valor(d.totais.vDesc)));
  if (d.totais.vOutro) l.push(par("ACRESCIMOS R$", valor(d.totais.vOutro)));
  if (d.totais.vFrete) l.push(par("FRETE R$", valor(d.totais.vFrete)));
  l.push(par("VALOR A PAGAR R$", valor(d.totais.vNF)));
  l.push(par("FORMA DE PAGAMENTO", "VALOR PAGO R$"));
  d.pagamentos.forEach((p) => l.push(par(p.descricao, valor(p.valorCentavos))));
  if (d.trocoCentavos) l.push(par("TROCO R$", valor(d.trocoCentavos)));
  l.push(linha());

  // Divisão IV — tributos
  l.push(par("ICMS TOTAL R$", valor(d.totais.vICMS)));
  l.push(linha());

  // Divisões V a VII — consulta, consumidor e identificação da NFC-e
  l.push(centro("Consulte pela Chave de Acesso em"));
  quebrar(d.urlConsulta).forEach((x) => l.push(x));
  // 11 grupos de 4 dígitos em duas linhas (6 + 5), para não cortar grupo no meio.
  const grupos = d.chaveAcesso.match(/.{1,4}/g)!;
  l.push(centro(grupos.slice(0, 6).join(" ")));
  l.push(centro(grupos.slice(6).join(" ")));
  l.push(linha());
  if (d.destinatario?.documento) {
    l.push(`CONSUMIDOR ${d.destinatario.documento.length === 14 ? "CNPJ" : "CPF"}: ${documentoFormatado(d.destinatario.documento)}`);
    if (d.destinatario.nome) quebrar(d.destinatario.nome).forEach((x) => l.push(x));
  } else {
    l.push("CONSUMIDOR NAO IDENTIFICADO");
  }
  l.push(linha());
  l.push(`NFC-e n ${String(d.numero).padStart(9, "0")}  Serie ${String(d.serie).padStart(3, "0")}`);
  l.push(`Emissao: ${dataHoraBr(d.emitidaEm)}`);
  if (d.protocolo) l.push(`Protocolo de autorizacao: ${d.protocolo}`);
  if (d.autorizadaEm) l.push(`Data de autorizacao: ${dataHoraBr(d.autorizadaEm)}`);

  // Divisão VIII — mensagens fiscais
  if (d.ambiente === "homologation") {
    l.push(linha("="));
    l.push(centro("EMITIDA EM AMBIENTE DE HOMOLOGACAO"));
    l.push(centro("SEM VALOR FISCAL"));
  }
  if (d.simulada) l.push(centro("*** EMISSOR SIMULADO - NAO ENVIADA A SEFAZ ***"));
  if (d.cancelada) l.push(centro("*** NFC-e CANCELADA ***"));
  l.push(linha("="));
  return l;
}
