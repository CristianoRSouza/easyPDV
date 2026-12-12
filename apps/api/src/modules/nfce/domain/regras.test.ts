import { describe, expect, it } from "vitest";
import {
  anoMesDaEmissao,
  avaliarCertificado,
  avaliarPrazoCancelamento,
  cnpjValido,
  cpfValido,
  danfeNaEmissao,
  danfeNaReimpressao,
  dataBr,
  dataHoraXml,
  dataLocal,
  formatarNcm,
  mensagemNcm,
  ncmVigente,
  tempoDesdeEmissao,
  urlConsultaNfce,
  validarDocumentoConsumidor,
  validarJustificativa,
} from "./regras";

describe("validarJustificativa (xJust 15..255)", () => {
  it("aceita de 15 a 255 caracteres, sem contar as pontas", () => {
    expect(validarJustificativa("  Cliente desistiu  ")).toEqual({ ok: true, valor: "Cliente desistiu" });
    expect(validarJustificativa("a".repeat(15)).ok).toBe(true);
    expect(validarJustificativa("a".repeat(255)).ok).toBe(true);
  });
  it("recusa curta, longa, vazia e só espaços", () => {
    expect(validarJustificativa("a".repeat(14))).toMatchObject({ ok: false, mensagem: expect.stringMatching(/15/) });
    expect(validarJustificativa("a".repeat(256))).toMatchObject({ ok: false, mensagem: expect.stringMatching(/255/) });
    expect(validarJustificativa("").ok).toBe(false);
    expect(validarJustificativa(" ".repeat(20)).ok).toBe(false);
    expect(validarJustificativa(undefined).ok).toBe(false);
  });
  it("junta espaços repetidos antes de contar", () => {
    expect(validarJustificativa("erro       de      digitação")).toEqual({ ok: true, valor: "erro de digitação" });
  });
});

describe("avaliarPrazoCancelamento (30 min)", () => {
  const aut = new Date("2026-12-10T15:00:00Z");
  it("dentro até 30 min inclusive", () => {
    expect(avaliarPrazoCancelamento(aut, new Date("2026-12-10T15:29:59Z"))).toMatchObject({ dentro: true, minutosDecorridos: 29 });
    expect(avaliarPrazoCancelamento(aut, new Date("2026-12-10T15:30:00Z")).dentro).toBe(true);
  });
  it("fora depois de 30 min", () => {
    expect(avaliarPrazoCancelamento(aut, new Date("2026-12-10T15:30:01Z"))).toMatchObject({ dentro: false, minutosDecorridos: 30 });
    expect(avaliarPrazoCancelamento(aut, new Date("2026-12-10T17:00:00Z"))).toMatchObject({ dentro: false, minutosDecorridos: 120 });
  });
});

describe("avaliarCertificado", () => {
  it("vencido depois do último dia; sem certificado = vencido", () => {
    expect(avaliarCertificado("2026-12-09", "2026-12-10")).toMatchObject({ vencido: true, diasRestantes: -1 });
    expect(avaliarCertificado(null, "2026-12-10").vencido).toBe(true);
  });
  it("alerta nos últimos 30 dias", () => {
    expect(avaliarCertificado("2026-12-10", "2026-12-10")).toMatchObject({ vencido: false, diasRestantes: 0, alerta: expect.stringMatching(/vence hoje \(10\/12\/2026\)/) });
    expect(avaliarCertificado("2026-12-11", "2026-12-10").alerta).toMatch(/vence amanhã/);
    expect(avaliarCertificado("2027-01-09", "2026-12-10").alerta).toMatch(/vence em 30 dias/);
  });
  it("sem alerta com folga", () => {
    expect(avaliarCertificado("2027-12-31", "2026-12-10")).toEqual({ vencido: false, diasRestantes: 386 });
  });
});

describe("NCM", () => {
  const extinto = { code: "22029000", description: "Outras bebidas", is_active: false, valid_from: "2012-01-01", valid_until: "2016-12-31" };
  const vigente = { code: "22029900", description: "Outras bebidas nao alcoolicas", is_active: true, valid_from: "2017-01-01", valid_until: null };
  it("vigência: ativo e dentro do intervalo", () => {
    expect(ncmVigente(vigente, "2026-12-10")).toBe(true);
    expect(ncmVigente({ ...vigente, valid_from: "2027-01-01" }, "2026-12-10")).toBe(false);
    expect(ncmVigente({ ...extinto, is_active: true }, "2026-12-10")).toBe(false);
    expect(ncmVigente({ ...vigente, is_active: false }, "2026-12-10")).toBe(false);
    expect(ncmVigente({ ...vigente, valid_until: "2026-12-10" }, "2026-12-10")).toBe(true);
  });
  it("formata e explica", () => {
    expect(formatarNcm("22029900")).toBe("2202.99.00");
    expect(mensagemNcm("22029900", vigente, "2026-12-10")).toEqual({ ativo: true, mensagem: "NCM 2202.99.00 válido: Outras bebidas nao alcoolicas." });
    expect(mensagemNcm("22029000", extinto, "2026-12-10")).toEqual({ ativo: false, mensagem: "NCM 2202.90.00 fora de vigência desde 31/12/2016." });
    expect(mensagemNcm("99999999", null, "2026-12-10").mensagem).toMatch(/não encontrado/);
    expect(mensagemNcm("22029900", { ...vigente, is_active: false }, "2026-12-10").mensagem).toMatch(/inativo/);
  });
});

describe("documento do consumidor", () => {
  it("CPF e CNPJ com DV", () => {
    expect(cpfValido("123.456.789-09")).toBe(true);
    expect(cpfValido("12345678900")).toBe(false);
    expect(cpfValido("11111111111")).toBe(false);
    expect(cnpjValido("11.222.333/0001-81")).toBe(true);
    expect(cnpjValido("11222333000182")).toBe(false);
  });
  it("vazio = não identificado; tamanho errado ou DV inválido = erro", () => {
    expect(validarDocumentoConsumidor("")).toEqual({ ok: true, valor: null });
    expect(validarDocumentoConsumidor(undefined)).toEqual({ ok: true, valor: null });
    expect(validarDocumentoConsumidor("123.456.789-09")).toEqual({ ok: true, valor: "12345678909" });
    expect(validarDocumentoConsumidor("12345678900")).toMatchObject({ ok: false, mensagem: "CPF do consumidor inválido." });
    expect(validarDocumentoConsumidor("11222333000182")).toMatchObject({ ok: false, mensagem: "CNPJ do consumidor inválido." });
    expect(validarDocumentoConsumidor("123")).toMatchObject({ ok: false });
  });
});

describe("impressão", () => {
  it("na emissão só completa/resumida imprimem", () => {
    expect(danfeNaEmissao("completa")).toBe("completa");
    expect(danfeNaEmissao("resumida")).toBe("resumida");
    expect(danfeNaEmissao("email")).toBeNull();
    expect(danfeNaEmissao("nenhuma")).toBeNull();
  });
  it("no /imprimir o clique sempre imprime (\"nenhuma\" vira completa)", () => {
    expect(danfeNaReimpressao("nenhuma")).toBe("completa");
    expect(danfeNaReimpressao("resumida")).toBe("resumida");
  });
});

describe("datas no fuso da loja", () => {
  // 02:30 UTC de 01/01 = 23:30 de 31/12 em São Paulo.
  const virada = new Date("2027-01-01T02:30:00Z");
  it("usa America/Sao_Paulo", () => {
    expect(dataLocal(virada)).toBe("2026-12-31");
    expect(dataBr(virada)).toBe("31/12/2026");
    expect(anoMesDaEmissao(virada)).toBe("2612");
    expect(dataHoraXml(virada)).toBe("2026-12-31T23:30:00-03:00");
  });
});

describe("tempoDesdeEmissao", () => {
  const e = new Date("2026-12-10T12:00:00Z");
  const em = (min: number) => new Date(e.getTime() + min * 60_000);
  it("texto pronto para o diálogo", () => {
    expect(tempoDesdeEmissao(e, em(0.5))).toEqual({ minutos: 0, texto: "menos de 1 minuto" });
    expect(tempoDesdeEmissao(e, em(1)).texto).toBe("1 minuto");
    expect(tempoDesdeEmissao(e, em(45)).texto).toBe("45 minutos");
    expect(tempoDesdeEmissao(e, em(60)).texto).toBe("1 hora");
    expect(tempoDesdeEmissao(e, em(125))).toEqual({ minutos: 125, texto: "2 horas e 5 minutos" });
    expect(tempoDesdeEmissao(e, em(60 * 24 * 2 + 60)).texto).toBe("2 dias e 1 hora");
    expect(tempoDesdeEmissao(e, em(-5)).minutos).toBe(0);
  });
});

describe("urlConsultaNfce", () => {
  it("SP por ambiente; outras UFs genéricas", () => {
    expect(urlConsultaNfce("SP", "homologation")).toContain("homologacao.nfce.fazenda.sp.gov.br");
    expect(urlConsultaNfce("sp", "production")).toBe("https://www.nfce.fazenda.sp.gov.br/NFCeConsultaPublica");
    expect(urlConsultaNfce("MG", "homologation")).toBe("https://homologacao.nfce.sefaz.mg.gov.br/consulta");
  });
});
