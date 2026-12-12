import { Logger } from "@nestjs/common";
import { formatarDecimalXml } from "../domain/calculos-fiscais";
import { gerarCNF, montarChaveAcesso } from "../domain/chave-acesso";
import type {
  EmissorFiscal,
  NfceParaEmitir,
  PedidoCancelamento,
  ResultadoCancelamento,
  ResultadoEmissao,
} from "../domain/emissor-fiscal";
import { anoMesDaEmissao, dataHoraXml, urlConsultaNfce } from "../domain/regras";

/** Texto que a SEFAZ exige no xProd do 1º item em homologação. */
export const XPROD_HOMOLOGACAO = "NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL";
const VERSAO_APLICACAO = "EASYPDV-V2-SIMULADO";

function esc(v: string | number): string {
  return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

/** `<tag>valor</tag>`; omite a tag quando o valor é vazio/nulo. */
function t(tag: string, valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return "";
  return `<${tag}>${esc(valor)}</${tag}>`;
}

const dec = formatarDecimalXml;
const qtd = (q: number) => q.toFixed(4);
const aliq = (bp: number) => (bp / 100).toFixed(2);

export interface OpcoesEmissorSimulado {
  /** Fonte de aleatoriedade do cNF e do protocolo (testes passam uma fixa). */
  aleatorio?: () => number;
  /** Relógio do recebimento/autorização. Padrão: `new Date()`. */
  agora?: () => Date;
}

/**
 * Emissor SIMULADO: monta a NFC-e de verdade no que é calculável (chave com DV, numeração, totais,
 * ICMS, XML procNFe com protocolo) e "autoriza" na hora, sem SEFAZ e sem assinatura digital.
 * Sempre homologação (tpAmb=2) e marcada como simulada, qualquer que seja o ambiente da loja.
 */
export class EmissorFiscalSimulado implements EmissorFiscal {
  private readonly log = new Logger("EmissorFiscalSimulado");
  private readonly aleatorio: () => number;
  private readonly agora: () => Date;

  constructor(opcoes: OpcoesEmissorSimulado = {}) {
    this.aleatorio = opcoes.aleatorio ?? Math.random;
    this.agora = opcoes.agora ?? (() => new Date());
  }

  private protocolo(cUF: number, quando: Date): string {
    // nProt: 1 dígito do tipo + cUF(2) + ano(2) + sequência(10) = 15 dígitos.
    const seq = String(Math.floor(this.aleatorio() * 10_000_000_000)).padStart(10, "0");
    return `1${String(cUF).padStart(2, "0")}${anoMesDaEmissao(quando).slice(0, 2)}${seq}`;
  }

  async emitir(n: NfceParaEmitir): Promise<ResultadoEmissao> {
    const cNF = gerarCNF(n.numero, this.aleatorio);
    const chave = montarChaveAcesso({
      cUF: n.emitente.cUF,
      anoMes: anoMesDaEmissao(n.emitidaEm),
      cnpj: n.emitente.cnpj,
      modelo: n.modelo,
      serie: n.serie,
      numero: n.numero,
      tpEmis: 1,
      cNF,
    });
    const recebidaEm = this.agora();
    const protocolo = this.protocolo(n.emitente.cUF, recebidaEm);
    const urlConsulta = urlConsultaNfce(n.emitente.uf, "homologation");
    const xml = montarProcNfe(n, { chave, cNF, protocolo, recebidaEm, urlConsulta });
    this.log.log(`NFC-e SIMULADA autorizada: série ${n.serie} nº ${n.numero}, chave ${chave}, protocolo ${protocolo}`);
    return {
      autorizada: true,
      chaveAcesso: chave,
      ambiente: "homologation",
      simulada: true,
      cStat: 100,
      xMotivo: "Autorizado o uso da NF-e (SIMULADO)",
      protocolo,
      autorizadaEm: recebidaEm,
      xml,
      urlConsulta,
    };
  }

  async cancelar(p: PedidoCancelamento): Promise<ResultadoCancelamento> {
    const registradoEm = this.agora();
    const protocolo = this.protocolo(p.cUF, registradoEm);
    const id = `ID110111${p.chaveAcesso}01`;
    const xml =
      `<?xml version="1.0" encoding="UTF-8"?>` +
      `<procEventoNFe versao="1.00" xmlns="http://www.portalfiscal.inf.br/nfe">` +
      `<evento versao="1.00"><infEvento Id="${id}">` +
      t("cOrgao", p.cUF) + t("tpAmb", 2) + t("CNPJ", p.cnpj) + t("chNFe", p.chaveAcesso) +
      t("dhEvento", dataHoraXml(p.solicitadoEm)) + t("tpEvento", "110111") + t("nSeqEvento", 1) + t("verEvento", "1.00") +
      `<detEvento versao="1.00">` + t("descEvento", "Cancelamento") + t("nProt", p.protocoloAutorizacao) + t("xJust", p.justificativa) + `</detEvento>` +
      `</infEvento></evento>` +
      `<retEvento versao="1.00"><infEvento>` +
      t("tpAmb", 2) + t("verAplic", VERSAO_APLICACAO) + t("cOrgao", p.cUF) + t("cStat", 135) +
      t("xMotivo", "Evento registrado e vinculado a NF-e (SIMULADO)") + t("chNFe", p.chaveAcesso) + t("tpEvento", "110111") +
      t("nSeqEvento", 1) + t("dhRegEvento", dataHoraXml(registradoEm)) + t("nProt", protocolo) +
      `</infEvento></retEvento></procEventoNFe>`;
    this.log.log(`Cancelamento SIMULADO registrado: chave ${p.chaveAcesso}, protocolo ${protocolo}`);
    return { registrado: true, cStat: 135, xMotivo: "Evento registrado e vinculado a NF-e (SIMULADO)", protocolo, registradoEm, xml };
  }
}

function montarProcNfe(
  n: NfceParaEmitir,
  x: { chave: string; cNF: number; protocolo: string; recebidaEm: Date; urlConsulta: string },
): string {
  const e = n.emitente;
  const ide =
    `<ide>` +
    t("cUF", e.cUF) + t("cNF", String(x.cNF).padStart(8, "0")) + t("natOp", "VENDA AO CONSUMIDOR") + t("mod", 65) +
    t("serie", n.serie) + t("nNF", n.numero) + t("dhEmi", dataHoraXml(n.emitidaEm)) + t("tpNF", 1) + t("idDest", 1) +
    t("cMunFG", e.codigoMunicipio) + t("tpImp", 4) + t("tpEmis", 1) + t("cDV", x.chave[43]) + t("tpAmb", 2) +
    t("finNFe", 1) + t("indFinal", 1) + t("indPres", 1) + t("procEmi", 0) + t("verProc", VERSAO_APLICACAO) +
    `</ide>`;
  const emit =
    `<emit>` + t("CNPJ", e.cnpj) + t("xNome", e.razaoSocial) + t("xFant", e.nomeFantasia) +
    `<enderEmit>` + t("xLgr", e.logradouro) + t("nro", e.numero ?? "S/N") + t("xCpl", e.complemento) + t("xBairro", e.bairro) +
    t("cMun", e.codigoMunicipio) + t("xMun", e.municipio) + t("UF", e.uf) + t("CEP", e.cep) + t("cPais", 1058) + t("xPais", "BRASIL") +
    t("fone", e.telefone) + `</enderEmit>` + t("IE", e.inscricaoEstadual) + t("CRT", 3) + `</emit>`;

  let dest = "";
  const d = n.destinatario;
  if (d && (d.documento || d.endereco)) {
    dest =
      `<dest>` + (d.documento ? t(d.documento.length === 14 ? "CNPJ" : "CPF", d.documento) : "") +
      t("xNome", d.nome) +
      (d.endereco
        ? `<enderDest>` + t("xLgr", d.endereco.logradouro) + t("nro", d.endereco.numero || "S/N") + t("xCpl", d.endereco.complemento) +
          t("xBairro", d.endereco.bairro) + t("cMun", d.endereco.codigoMunicipio) + t("xMun", d.endereco.municipio) + t("UF", d.endereco.uf) +
          t("CEP", d.endereco.cep) + `</enderDest>`
        : "") +
      t("indIEDest", 9) + t("email", d.email) + `</dest>`;
  }

  const det = n.itens
    .map((it, i) => {
      const xProd = i === 0 ? XPROD_HOMOLOGACAO : it.descricao;
      const vUn = it.valorUnitarioCentavos / 100;
      return (
        `<det nItem="${it.nItem}"><prod>` +
        t("cProd", it.codigo) + t("cEAN", "SEM GTIN") + t("xProd", xProd) + t("NCM", it.ncm) + t("CFOP", it.cfop) +
        t("uCom", it.unidade) + t("qCom", qtd(it.quantidade)) + t("vUnCom", vUn.toFixed(2)) + t("vProd", dec(it.vProd)) +
        t("cEANTrib", "SEM GTIN") + t("uTrib", it.unidade) + t("qTrib", qtd(it.quantidade)) + t("vUnTrib", vUn.toFixed(2)) +
        (it.vFrete ? t("vFrete", dec(it.vFrete)) : "") + (it.vDesc ? t("vDesc", dec(it.vDesc)) : "") +
        (it.vOutro ? t("vOutro", dec(it.vOutro)) : "") + t("indTot", 1) +
        `</prod><imposto>` +
        `<ICMS><ICMS00>` + t("orig", 0) + t("CST", "00") + t("modBC", 3) + t("vBC", dec(it.vBC)) + t("pICMS", aliq(it.pICMSBp)) +
        t("vICMS", dec(it.vICMS)) + `</ICMS00></ICMS>` +
        `<PIS><PISNT>` + t("CST", "07") + `</PISNT></PIS><COFINS><COFINSNT>` + t("CST", "07") + `</COFINSNT></COFINS>` +
        `</imposto></det>`
      );
    })
    .join("");

  const tot = n.totais;
  const total =
    `<total><ICMSTot>` + t("vBC", dec(tot.vBC)) + t("vICMS", dec(tot.vICMS)) + t("vICMSDeson", "0.00") + t("vFCP", "0.00") +
    t("vBCST", "0.00") + t("vST", "0.00") + t("vFCPST", "0.00") + t("vFCPSTRet", "0.00") + t("vProd", dec(tot.vProd)) +
    t("vFrete", dec(tot.vFrete)) + t("vSeg", "0.00") + t("vDesc", dec(tot.vDesc)) + t("vII", "0.00") + t("vIPI", "0.00") +
    t("vIPIDevol", "0.00") + t("vPIS", "0.00") + t("vCOFINS", "0.00") + t("vOutro", dec(tot.vOutro)) + t("vNF", dec(tot.vNF)) +
    `</ICMSTot></total>`;
  const pag =
    `<pag>` + n.pagamentos.map((p) => `<detPag>` + t("tPag", p.tPag) + t("vPag", dec(p.valorCentavos)) + `</detPag>`).join("") +
    (n.trocoCentavos ? t("vTroco", dec(n.trocoCentavos)) : "") + `</pag>`;
  const infAdic =
    `<infAdic>` + t("infCpl", ["NFC-e EMITIDA PELO EMISSOR SIMULADO DO EASYPDV V2 - SEM VALOR FISCAL", n.informacoesComplementares].filter(Boolean).join(" | ")) +
    `</infAdic>`;
  const supl = `<infNFeSupl>` + t("qrCode", `${x.urlConsulta}?p=${x.chave}|2|2|SIMULADO`) + t("urlChave", x.urlConsulta) + `</infNFeSupl>`;

  const nfe =
    `<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe versao="4.00" Id="NFe${x.chave}">` +
    ide + emit + dest + det + total + `<transp>` + t("modFrete", 9) + `</transp>` + pag + infAdic +
    `</infNFe>` + supl + `</NFe>`;
  const prot =
    `<protNFe versao="4.00"><infProt>` + t("tpAmb", 2) + t("verAplic", VERSAO_APLICACAO) + t("chNFe", x.chave) +
    t("dhRecbto", dataHoraXml(x.recebidaEm)) + t("nProt", x.protocolo) + t("digVal", "SIMULADO") + t("cStat", 100) +
    t("xMotivo", "Autorizado o uso da NF-e (SIMULADO)") + `</infProt></protNFe>`;
  return `<?xml version="1.0" encoding="UTF-8"?><nfeProc versao="4.00" xmlns="http://www.portalfiscal.inf.br/nfe">${nfe}${prot}</nfeProc>`;
}
