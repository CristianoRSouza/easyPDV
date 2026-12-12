import { exigeDupla, idLiberacaoNumero, pedeLiberacao } from "./liberacao";

describe("liberação", () => {
  it("reconhece quando a API pede liberação (403 ou mensagem)", () => {
    expect(pedeLiberacao({ success: false, statusCode: 403, msgErro: "Estorno exige liberação" })).toBe("Estorno exige liberação");
    expect(pedeLiberacao({ success: false, statuscode: 403, erro: "" })).toBe("Operação exige liberação por senha.");
    expect(pedeLiberacao({ success: false, statuscode: 409, erro: "Desconto acima do teto: informe a senha do supervisor" })).toMatch(/teto/);
    expect(pedeLiberacao({ success: false, statusCode: 409, msgErro: "Venda já fechada" })).toBeNull();
    expect(pedeLiberacao({ success: true })).toBeNull();
    expect(pedeLiberacao(null)).toBeNull();
  });

  it("dupla liberação e id_liberacao", () => {
    const op = { n_codigooperador: 2, str_nome: "SUP", str_desativar_dupla_liberacao: "N" as const };
    expect(exigeDupla("S", op)).toBe(true);
    expect(exigeDupla("S", { ...op, str_desativar_dupla_liberacao: "S" })).toBe(false);
    expect(exigeDupla("N", op)).toBe(false);
    expect(idLiberacaoNumero("15")).toBe(15);
    expect(idLiberacaoNumero(undefined)).toBeNull();
    expect(idLiberacaoNumero("abc")).toBeNull();
  });
});
