import { describe, expect, it } from "vitest";
import { chaveAcessoValida, desmontarChaveAcesso } from "../domain/chave-acesso";
import type { NfceParaEmitir } from "../domain/emissor-fiscal";
import { EmissorFiscalSimulado, XPROD_HOMOLOGACAO } from "./emissor-fiscal-simulado";

const nfce: NfceParaEmitir = {
  ambiente: "production",
  modelo: 65,
  serie: 301,
  numero: 42,
  emitidaEm: new Date("2026-12-10T15:00:00Z"),
  emitente: {
    cnpj: "11222333000181", inscricaoEstadual: "110042490114", razaoSocial: "LANCHONETE & CIA <LTDA>", nomeFantasia: null,
    logradouro: "AVENIDA PAULISTA", numero: "1000", complemento: null, bairro: "BELA VISTA", codigoMunicipio: 3550308,
    municipio: "SAO PAULO", uf: "SP", cUF: 35, cep: "01310100", telefone: null,
  },
  destinatario: { documento: "12345678909", nome: "JOSE", email: null, endereco: null },
  itens: [
    { nItem: 1, codigo: "1001", descricao: "X-BURGUER", ncm: "21069090", cfop: "5102", unidade: "UN", quantidade: 2, valorUnitarioCentavos: 1495, vProd: 2990, vDesc: 0, vOutro: 0, vFrete: 0, vBC: 2990, pICMSBp: 1800, vICMS: 538 },
    { nItem: 2, codigo: "2001", descricao: "REFRIGERANTE", ncm: "22021000", cfop: "5405", unidade: "UN", quantidade: 1, valorUnitarioCentavos: 600, vProd: 600, vDesc: 10, vOutro: 0, vFrete: 0, vBC: 590, pICMSBp: 1800, vICMS: 106 },
  ],
  totais: { vProd: 3590, vDesc: 10, vOutro: 0, vFrete: 0, vBC: 3580, vICMS: 644, vNF: 3580 },
  pagamentos: [{ tPag: "01", descricao: "DINHEIRO", valorCentavos: 4000 }],
  trocoCentavos: 420,
  informacoesComplementares: null,
};

describe("EmissorFiscalSimulado", () => {
  const relogio = () => new Date("2026-12-10T15:00:02Z");

  it("autoriza com chave válida, protocolo de 15 dígitos, homologação e marca de simulado", async () => {
    const r = await new EmissorFiscalSimulado({ aleatorio: () => 0.48151623, agora: relogio }).emitir(nfce);
    expect(r).toMatchObject({ autorizada: true, ambiente: "homologation", simulada: true, cStat: 100 });
    expect(chaveAcessoValida(r.chaveAcesso)).toBe(true);
    expect(desmontarChaveAcesso(r.chaveAcesso)).toMatchObject({ cUF: 35, anoMes: "2612", cnpj: "11222333000181", modelo: 65, serie: 301, numero: 42, tpEmis: 1, cNF: 48151623 });
    expect(r.protocolo).toMatch(/^13526\d{10}$/);
    expect(r.autorizadaEm).toEqual(relogio());
  });

  it("XML procNFe mínimo: tpAmb=2, totais, pagamento, troco, aviso e escape", async () => {
    const { xml, chaveAcesso, protocolo } = await new EmissorFiscalSimulado({ aleatorio: () => 0.48151623, agora: relogio }).emitir(nfce);
    expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?><nfeProc versao="4.00"/);
    expect(xml).toContain(`<infNFe versao="4.00" Id="NFe${chaveAcesso}">`);
    expect(xml).toContain("<tpAmb>2</tpAmb>");
    expect(xml).toContain("<mod>65</mod><serie>301</serie><nNF>42</nNF>");
    expect(xml).toContain("<dhEmi>2026-12-10T12:00:00-03:00</dhEmi>");
    expect(xml).toContain(`<cDV>${chaveAcesso[43]}</cDV>`);
    expect(xml).toContain(`<xProd>${XPROD_HOMOLOGACAO}</xProd>`);
    expect(xml).toContain("<xProd>REFRIGERANTE</xProd>");
    expect(xml).toContain("<CPF>12345678909</CPF>");
    expect(xml).toContain("<vBC>35.80</vBC><vICMS>6.44</vICMS>");
    expect(xml).toContain("<vNF>35.80</vNF>");
    expect(xml).toContain("<detPag><tPag>01</tPag><vPag>40.00</vPag></detPag><vTroco>4.20</vTroco>");
    expect(xml).toContain("<qCom>2.0000</qCom><vUnCom>14.95</vUnCom>");
    expect(xml).toContain("<pICMS>18.00</pICMS>");
    expect(xml).toContain("LANCHONETE &amp; CIA &lt;LTDA&gt;");
    expect(xml).toContain("SEM VALOR FISCAL");
    expect(xml).toContain(`<nProt>${protocolo}</nProt>`);
    expect(xml).toContain("<cStat>100</cStat>");
  });

  it("cancelamento registra evento 110111 com cStat 135", async () => {
    const r = await new EmissorFiscalSimulado({ aleatorio: () => 0.1, agora: relogio }).cancelar({
      chaveAcesso: "35261211222333000181653010000000421048151623",
      protocoloAutorizacao: "135260000000001",
      justificativa: "Cliente desistiu da compra",
      cnpj: "11222333000181",
      cUF: 35,
      ambiente: "homologation",
      solicitadoEm: relogio(),
    });
    expect(r).toMatchObject({ registrado: true, cStat: 135 });
    expect(r.protocolo).toMatch(/^\d{15}$/);
    expect(r.xml).toContain("<tpEvento>110111</tpEvento>");
    expect(r.xml).toContain("<xJust>Cliente desistiu da compra</xJust>");
  });
});
