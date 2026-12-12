import { fireEvent, screen, waitFor } from "@testing-library/react";
import { jsonResponse, renderComQuery, rotear } from "@/test/render";
import { LoginForm } from "./LoginForm";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  document.cookie = "pdv_terminal=7; Path=/";
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.cookie = "pdv_terminal=; Path=/; Max-Age=0";
});

const USUARIO = { success: true, codigoOperador: 12, nomeOperador: "MARIA SILVA", foto: "" };

async function identificarOperador() {
  renderComQuery(<LoginForm />);
  const codigo = await screen.findByLabelText("Código do usuário");
  // Teclado virtual: 1, 2.
  fireEvent.click(screen.getByRole("button", { name: "1" }));
  fireEvent.click(screen.getByRole("button", { name: "2" }));
  expect(codigo).toHaveValue("12");
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  await screen.findByText("MARIA SILVA");
}

describe("LoginForm", () => {
  it("fluxo feliz: código → senha → entra com o terminal da máquina e vai para /", async () => {
    let corpoLogin: unknown;
    fetchMock.mockImplementation(
      rotear({
        "GET /api/pdv/auth/usuario/12": () => jsonResponse(USUARIO),
        "POST /api/session/login": (init) => {
          corpoLogin = JSON.parse(String(init?.body));
          return jsonResponse({ success: true, operador: { codigoOperador: 12, nomeOperador: "MARIA SILVA", codigoTerminal: 7, codigoLoja: 1 } });
        },
      }),
    );

    await identificarOperador();
    expect(screen.getByText("Terminal 7")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "4321" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(corpoLogin).toEqual({ codigoOperador: 12, senha: "4321", codigoTerminal: 7 });
    expect(toast.success).toHaveBeenCalledWith("Bem-vindo, MARIA SILVA!");
  });

  it("senha errada: mostra o erro da API, limpa a senha e não navega", async () => {
    fetchMock.mockImplementation(
      rotear({
        "GET /api/pdv/auth/usuario/12": () => jsonResponse(USUARIO),
        "POST /api/session/login": () => jsonResponse({ success: false, erro: "Senha inválida" }),
      }),
    );

    await identificarOperador();
    const senha = screen.getByLabelText("Senha");
    fireEvent.change(senha, { target: { value: "0000" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Senha inválida"));
    expect(replace).not.toHaveBeenCalled();
    expect(senha).toHaveValue("");
    expect(screen.getByText("MARIA SILVA")).toBeInTheDocument();
  });

  it("usuário inexistente mostra o erro (o legado engolia)", async () => {
    fetchMock.mockImplementation(rotear({ "GET /api/pdv/auth/usuario/99": () => jsonResponse({ success: false, erro: "Usuário não encontrado" }, 404) }));
    renderComQuery(<LoginForm />);
    fireEvent.change(await screen.findByLabelText("Código do usuário"), { target: { value: "99" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Usuário não encontrado"));
  });

  it("sem terminal configurado pede o terminal e grava o cookie", async () => {
    document.cookie = "pdv_terminal=; Path=/; Max-Age=0";
    renderComQuery(<LoginForm />);
    const campo = await screen.findByLabelText("Código do terminal");
    fireEvent.change(campo, { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar terminal" }));
    await waitFor(() => expect(document.cookie).toContain("pdv_terminal=5"));
    expect(await screen.findByText("Terminal 5")).toBeInTheDocument();
  });
});
