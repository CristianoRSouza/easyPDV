import { describe, expect, it } from "vitest";
import { LARGURA_BOBINA, montarDanfeNfce, type DadosDanfe } from "./danfe";

const dados: DadosDanfe = {
  emitente: {
    cnpj: "11222333000181", inscricaoEstadual: "110042490114", razaoSocial: "LANCHONETE SABOR DA ESQUINA LTDA",
    nomeFantasia: "SABOR DA ESQUINA", logradouro: "AVENIDA PAULISTA", numero: "1000", complemento: "LOJA 2",
    bairro: "BELA VISTA", codigoMunicipio: 3550308, municipio: "SAO PAULO", uf: "SP", cUF: 35, cep: "01310100", telefone: null,
  },
  numero: 12,
  serie: 1,
  chaveAcesso: "35261211222333000181650010000000121048151623",
  protocolo: "135260000000001",
  autorizadaEm: new Date("2026-12-10T15:00:01Z"),
  emitidaEm: new Date("2026-12-10T15:00:00Z"),
  ambiente: "homologation",
  simulada: true,
  cancelada: false,
  urlConsulta: "https://www.homologacao.nfce.fazenda.sp.gov.br/NFCeConsultaPublica",
  itens: [
    { codigo: "1001", descricao: "X-BURGUER", quantidade: 2, unidade: "UN", valorUnitarioCentavos: 1495, totalCentavos: 2990 },
    { codigo: "3004", descricao: "COXINHA POR KG", quantidade: 0.35, unidade: "KG", valorUnitarioCentavos: 6000, totalCentavos: 2100 },
  ],
  totais: { vProd: 5090, vDesc: 90, vOutro: 0, vFrete: 0, vNF: 5000, vICMS: 900 },
  pagamentos: [{ descricao: "DINHEIRO", valorCentavos: 5000 }],
  trocoCentavos: 0,
  destinatario: { documento: "12345678909", nome: "JOSE DA SILVA" },
};

describe("montarDanfeNfce", () => {
  it("completa traz itens, totais, chave, protocolo e o aviso de homologação/simulado", () => {
    const l = montarDanfeNfce(dados, "completa");
    const texto = l.join("\n");
    expect(l.every((x) => x.length <= LARGURA_BOBINA)).toBe(true);
    expect(texto).toContain("LANCHONETE SABOR DA ESQUINA LTDA");
    expect(texto).toContain("CNPJ: 11.222.333/0001-81");
    expect(texto).toContain("001 1001 X-BURGUER");
    expect(texto).toMatch(/2 UN x 14,95\s+29,90/);
    expect(texto).toMatch(/0,350 KG x 60,00\s+21,00/);
    expect(texto).toMatch(/DESCONTOS R\$\s+0,90/);
    expect(texto).toMatch(/VALOR A PAGAR R\$\s+50,00/);
    expect(texto).toMatch(/DINHEIRO\s+50,00/);
    expect(texto).toMatch(/ICMS TOTAL R\$\s+9,00/);
    expect(texto).toContain("3526 1211 2223 3300 0181 6500");
    expect(texto).toContain("1000 0000 1210 4815 1623");
    expect(texto).toContain("CONSUMIDOR CPF: 123.456.789-09");
    expect(texto).toContain("NFC-e n 000000012  Serie 001");
    expect(texto).toContain("Protocolo de autorizacao: 135260000000001");
    expect(texto).toContain("Emissao: 10/12/2026 12:00:00");
    expect(texto).toContain("SEM VALOR FISCAL");
    expect(texto).toContain("EMISSOR SIMULADO");
  });

  it("resumida omite os itens", () => {
    const texto = montarDanfeNfce(dados, "resumida").join("\n");
    expect(texto).toContain("(DANFE NFC-e resumido)");
    expect(texto).not.toContain("X-BURGUER");
    expect(texto).toMatch(/QTD. TOTAL DE ITENS\s+2/);
  });

  it("consumidor não identificado, produção e cancelada", () => {
    const texto = montarDanfeNfce({ ...dados, destinatario: null, ambiente: "production", simulada: false, cancelada: true, trocoCentavos: 500 }, "completa").join("\n");
    expect(texto).toContain("CONSUMIDOR NAO IDENTIFICADO");
    expect(texto).not.toContain("HOMOLOGACAO");
    expect(texto).toContain("NFC-e CANCELADA");
    expect(texto).toMatch(/TROCO R\$\s+5,00/);
  });
});
