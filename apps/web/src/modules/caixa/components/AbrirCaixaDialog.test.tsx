import { fireEvent, screen, waitFor } from "@testing-library/react";
import { jsonResponse, renderComQuery, rotear } from "@/test/render";
import { AbrirCaixaDialog } from "./AbrirCaixaDialog";

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const SESSAO = { success: true, operador: { codigoOperador: 12, nomeOperador: "MARIA", codigoTerminal: 7, codigoLoja: 1 } };
const DADOS = { success: true, terminal: { codigo: 7, nome: "CAIXA 01" }, dataHoraServidor: "10/12/2026 08:00", proximoControleCaixa: 346, saldoAnterior: 150.5 };

describe("AbrirCaixaDialog", () => {
  it("mostra os dados de abertura, digita o reforço e abre o caixa", async () => {
    let corpo: unknown;
    fetchMock.mockImplementation(
      rotear({
        "GET /api/session": () => jsonResponse(SESSAO),
        "GET /api/pdv/caixa/abertura": () => jsonResponse(DADOS),
        "POST /api/pdv/caixa/abertura": (init) => {
          corpo = JSON.parse(String(init?.body));
          return jsonResponse({ success: true, caixa: { n_controlecaixa: 346, terminal: DADOS.terminal, dataAbertura: "2026-12-10" } });
        },
      }),
    );
    const onSuccess = vi.fn();
    const onOpenChange = vi.fn();
    renderComQuery(<AbrirCaixaDialog open onOpenChange={onOpenChange} onSuccess={onSuccess} />);

    expect(await screen.findByText("7 - CAIXA 01")).toBeInTheDocument();
    expect(screen.getByText("346")).toBeInTheDocument();
    expect(screen.getByText("R$ 150,50")).toBeInTheDocument();
    await screen.findByText("12 - MARIA");

    // 1, 2, 3, 00 → 12300 centavos = R$ 123,00.
    for (const tecla of ["1", "2", "3", "00"]) fireEvent.click(screen.getByRole("button", { name: tecla }));
    expect(screen.getByTestId("valor-reforco")).toHaveTextContent("R$ 123,00");

    fireEvent.click(screen.getByRole("button", { name: /Confirma/ }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(corpo).toEqual({ codigoOperador: 12, suprimentoInicial: 123 });
    expect(toast.success).toHaveBeenCalledWith("Caixa aberto com sucesso!");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("teclado físico: dígitos, Backspace e Enter", async () => {
    let corpo: unknown;
    fetchMock.mockImplementation(
      rotear({
        "GET /api/session": () => jsonResponse(SESSAO),
        "GET /api/pdv/caixa/abertura": () => jsonResponse(DADOS),
        "POST /api/pdv/caixa/abertura": (init) => {
          corpo = JSON.parse(String(init?.body));
          return jsonResponse({ success: true, caixa: { n_controlecaixa: 346, terminal: DADOS.terminal, dataAbertura: "2026-12-10" } });
        },
      }),
    );
    renderComQuery(<AbrirCaixaDialog open onOpenChange={vi.fn()} />);
    await screen.findByText("12 - MARIA");
    const dialogo = screen.getByRole("dialog");
    for (const key of ["5", "0", "9", "Backspace", "0"]) fireEvent.keyDown(dialogo, { key });
    expect(screen.getByTestId("valor-reforco")).toHaveTextContent("R$ 5,00");
    fireEvent.keyDown(dialogo, { key: "Enter" });
    await waitFor(() => expect(corpo).toEqual({ codigoOperador: 12, suprimentoInicial: 5 }));
  });

  it("recusa da API mostra o erro e mantém o diálogo aberto", async () => {
    fetchMock.mockImplementation(
      rotear({
        "GET /api/session": () => jsonResponse(SESSAO),
        "GET /api/pdv/caixa/abertura": () => jsonResponse(DADOS),
        "POST /api/pdv/caixa/abertura": () => jsonResponse({ success: false, erro: "Já existe caixa aberto hoje para este terminal." }, 409),
      }),
    );
    const onOpenChange = vi.fn();
    renderComQuery(<AbrirCaixaDialog open onOpenChange={onOpenChange} />);
    await screen.findByText("12 - MARIA");
    fireEvent.click(screen.getByRole("button", { name: /Confirma/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Já existe caixa aberto hoje para este terminal."));
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
