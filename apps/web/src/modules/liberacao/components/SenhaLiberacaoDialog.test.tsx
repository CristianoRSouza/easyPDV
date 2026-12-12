import { fireEvent, screen, waitFor } from "@testing-library/react";
import { jsonResponse, renderComQuery, rotear } from "@/test/render";
import { SenhaLiberacaoDialog } from "./SenhaLiberacaoDialog";

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const SESSAO = { success: true, operador: { codigoOperador: 12, nomeOperador: "MARIA", codigoTerminal: 3, codigoLoja: 1 } };
const SEM_SENHA = { success: true, statuscode: 200, msgerro: "", data: { precisa_senha: false, mensagem: "", observacao_senha: "", codigo_nivel_acesso: 0, str_descr_nivel_acesso: "", operadores: [] } };
const PEDE_SUPERVISOR = (dupla: "S" | "N") => ({
  success: true,
  statuscode: 200,
  msgerro: "",
  data: {
    precisa_senha: true,
    mensagem: "Estorno de item",
    observacao_senha: "",
    codigo_nivel_acesso: 5,
    str_descr_nivel_acesso: "SUPERVISOR",
    ativaduplliberacao: dupla,
    operadores: [
      { n_codigooperador: 2, str_nome: "ANA", str_desativar_dupla_liberacao: "N" },
      { n_codigooperador: 3, str_nome: "BETO", str_desativar_dupla_liberacao: "N" },
    ],
  },
});
const corpo = (init?: RequestInit) => JSON.parse(String(init?.body));

function abrir(onLiberado = vi.fn(), onOpenChange = vi.fn()) {
  renderComQuery(
    <SenhaLiberacaoDialog open onOpenChange={onOpenChange} codigoOperacao={31} mensagem="Estornar item" n_controlecaixa={346} n_codigocupom={12} onLiberado={onLiberado} />,
  );
  return { onLiberado, onOpenChange };
}

async function digitarSenha(codigo: string, senha: string) {
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${codigo} `) }));
  fireEvent.change(screen.getByPlaceholderText("Digite a senha"), { target: { value: senha } });
  fireEvent.click(screen.getByRole("button", { name: /^Confirma/ }));
}

describe("SenhaLiberacaoDialog", () => {
  it("sem senha exigida libera direto com o operador da sessão e o terminal da sessão", async () => {
    const corpos: unknown[] = [];
    fetchMock.mockImplementation(
      rotear({
        "GET /api/session": () => jsonResponse(SESSAO),
        "POST /api/pdv/operador/ultimoacesso": (i) => (corpos.push(corpo(i)), jsonResponse(SEM_SENHA)),
        "POST /api/pdv/operador/pedirsenha": (i) => (corpos.push(corpo(i)), jsonResponse(SEM_SENHA)),
      }),
    );
    const { onLiberado, onOpenChange } = abrir();
    await waitFor(() => expect(onLiberado).toHaveBeenCalledWith({ idLiberacao: null, codigoOperadorLiberou: 12 }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    // Terminal da sessão (o legado mandava 7 fixo).
    expect(corpos).toEqual([
      { codigo_terminal: 3, entrada_sistema: false },
      { codigo_operacao: 31, observacao_senha: "Estornar item", codigo_terminal: 3, leitor_biometrico_terminal: "N" },
    ]);
  });

  it("dupla liberação: duas etapas com operadores diferentes e o id da 1ª na 2ª", async () => {
    const validacoes: Record<string, unknown>[] = [];
    fetchMock.mockImplementation(
      rotear({
        "GET /api/session": () => jsonResponse(SESSAO),
        "POST /api/pdv/operador/ultimoacesso": () => jsonResponse(SEM_SENHA),
        "POST /api/pdv/operador/pedirsenha": () => jsonResponse(PEDE_SUPERVISOR("S")),
        "POST /api/pdv/operador/validarsenha": (i) => {
          const c = corpo(i);
          validacoes.push(c);
          return jsonResponse({ success: true, statuscode: 200, msgerro: "", data: { autorizado: true, mensagem: "ok", id_liberacao: c.etapa === 1 ? "77" : "77" } });
        },
      }),
    );
    const { onLiberado } = abrir();
    await digitarSenha("2", "1234");
    expect(await screen.findByText(/1ª etapa OK: 2 - ANA/)).toBeInTheDocument();

    // Mesmo operador na 2ª etapa é recusado sem chamar a API.
    await digitarSenha("2", "1234");
    expect(await screen.findByText(/devem ser diferentes/)).toBeInTheDocument();
    expect(validacoes).toHaveLength(1);

    await digitarSenha("3", "9999");
    await waitFor(() => expect(onLiberado).toHaveBeenCalledWith({ idLiberacao: 77, codigoOperadorLiberou: 2 }));
    expect(validacoes[0]).toMatchObject({ codigo_terminal: 3, codigo_operador_digitado: 2, senha_digitada: "1234", etapa: 1, codigo_operacao: 31, n_controlecaixa: 346, n_codigocupom: 12, codigo_nivel_acesso: 5 });
    expect(validacoes[1]).toMatchObject({ codigo_operador_digitado: 3, etapa: 2, id_liberacao: 77 });
  });

  it("senha recusada mostra a mensagem e não libera", async () => {
    fetchMock.mockImplementation(
      rotear({
        "GET /api/session": () => jsonResponse(SESSAO),
        "POST /api/pdv/operador/ultimoacesso": () => jsonResponse(SEM_SENHA),
        "POST /api/pdv/operador/pedirsenha": () => jsonResponse(PEDE_SUPERVISOR("N")),
        "POST /api/pdv/operador/validarsenha": () => jsonResponse({ success: true, statuscode: 200, msgerro: "", data: { autorizado: false, mensagem: "Senha inválida" } }),
      }),
    );
    const { onLiberado } = abrir();
    await digitarSenha("3", "0000");
    expect(await screen.findByText("Senha inválida")).toBeInTheDocument();
    expect(onLiberado).not.toHaveBeenCalled();
  });

  it("último acesso vencido pede a senha do próprio operador antes da operação", async () => {
    const chamadas: string[] = [];
    fetchMock.mockImplementation(
      rotear({
        "GET /api/session": () => jsonResponse(SESSAO),
        "POST /api/pdv/operador/ultimoacesso": () => {
          chamadas.push("ultimoacesso");
          const r = PEDE_SUPERVISOR("N");
          return jsonResponse({ ...r, data: { ...r.data, operadores: [{ n_codigooperador: 12, str_nome: "MARIA", str_desativar_dupla_liberacao: "N" }] } });
        },
        "POST /api/pdv/operador/validarsenha": (i) => {
          chamadas.push(`validar:${corpo(i).codigo_operacao ?? "-"}`);
          return jsonResponse({ success: true, statuscode: 200, msgerro: "", data: { autorizado: true, mensagem: "ok" } });
        },
        "POST /api/pdv/operador/pedirsenha": () => (chamadas.push("pedirsenha"), jsonResponse(SEM_SENHA)),
      }),
    );
    const { onLiberado } = abrir();
    expect(await screen.findByText("Confirme sua senha")).toBeInTheDocument();
    await digitarSenha("12", "1");
    await waitFor(() => expect(onLiberado).toHaveBeenCalledWith({ idLiberacao: null, codigoOperadorLiberou: 12 }));
    expect(chamadas).toEqual(["ultimoacesso", "validar:-", "pedirsenha"]);
  });
});
