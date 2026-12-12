import type { ClienteConsulta } from "@easypdv/shared";
import { clienteSelecionado, corpoConsulta, filtroPreenchido, formatarDocumento, formatarTelefone, statusCredito, valorDoFiltro } from "./cliente";

describe("cliente", () => {
  it("máscaras", () => {
    expect(formatarTelefone("11999998888")).toBe("(11) 99999-8888");
    expect(formatarTelefone("1133334444")).toBe("(11) 3333-4444");
    expect(formatarTelefone("119")).toBe("(11) 9");
    expect(formatarDocumento("12345678901")).toBe("123.456.789-01");
    expect(formatarDocumento("12345678000190")).toBe("12.345.678/0001-90");
    expect(valorDoFiltro("palavra_chave", "silva")).toBe("SILVA");
  });

  it("corpo da consulta com um filtro só", () => {
    const corpo = corpoConsulta({ campo: "cpf", valor: " 123 " });
    expect(corpo).toMatchObject({ ativo: "S", excluido: "N", cpf: "123", palavra_chave: "", telefone: "" });
    expect(Object.values(corpo).filter((v) => v !== "").length).toBe(3);
    expect(filtroPreenchido(null)).toBe(false);
    expect(filtroPreenchido({ campo: "cpf", valor: "  " })).toBe(false);
  });

  it("status de crédito e cliente selecionado", () => {
    expect(statusCredito("B")).toEqual({ rotulo: "Cliente bloqueado", tom: "destructive" });
    expect(statusCredito("X")).toBeNull();
    const c = { codigo_cliente: "1-0001", razao_nome: "", fantasia_conjunta: "LOJA", cnpj_cpf: "123", fone1: "", fone2: "1199", fone3: "", status_credito: "L", obs: "VIP" } as ClienteConsulta;
    expect(clienteSelecionado(c)).toEqual({ codigo: "1-0001", nome: "LOJA", documento: "123", telefone: "1199", status_credito: "L", obs: "VIP" });
  });
});
