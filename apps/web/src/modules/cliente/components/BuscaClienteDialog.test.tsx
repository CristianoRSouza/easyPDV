import { fireEvent, screen, waitFor } from "@testing-library/react";
import { jsonResponse, renderComQuery, rotear } from "@/test/render";
import { BuscaClienteDialog } from "./BuscaClienteDialog";

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const cliente = (codigo: string, nome: string, status = "L") => ({
  codigo_cliente: codigo, fantasia_conjunta: "", razao_nome: nome, cnpj_cpf: "12345678901", ie_rg: "", endereco: "RUA A", end_numero: "1", bairro: "CENTRO",
  cidade: "SAO PAULO", estado: "SP", cep: "01001000", fone1: "11999998888", fone2: "", fone3: "", status_cliente: "", ativo_inativo: "ATIVO", status_credito: status,
});

describe("BuscaClienteDialog", () => {
  it("busca por um filtro (os outros vão vazios), navega com ↓ e escolhe com Enter", async () => {
    let enviado: Record<string, string> = {};
    fetchMock.mockImplementation(
      rotear({
        "POST /api/pdv/cliente/consultar": (i) => {
          enviado = JSON.parse(String(i?.body));
          return jsonResponse({ success: true, statusCode: 200, data: { total: 2, clientes: [cliente("1-0001", "JOAO SILVA"), cliente("1-0002", "MARIA SILVA", "B")] } });
        },
      }),
    );
    const onSelecionar = vi.fn();
    const onOpenChange = vi.fn();
    renderComQuery(<BuscaClienteDialog open onOpenChange={onOpenChange} onSelecionar={onSelecionar} />);

    fireEvent.change(screen.getByPlaceholderText("Nome/razão"), { target: { value: "joao" } });
    fireEvent.change(screen.getByPlaceholderText("Ex.: SILVA"), { target: { value: "silva" } });
    fireEvent.keyDown(screen.getByPlaceholderText("Ex.: SILVA"), { key: "Enter" });

    expect(await screen.findByText("MARIA SILVA")).toBeInTheDocument();
    expect(screen.getByText("Cliente bloqueado")).toBeInTheDocument();
    // Filtros exclusivos: preencher a palavra-chave limpou o nome.
    expect(enviado).toMatchObject({ palavra_chave: "SILVA", razao_social_ou_nome: "", ativo: "S", excluido: "N" });

    const dialogo = screen.getByRole("dialog");
    fireEvent.keyDown(dialogo, { key: "ArrowDown" });
    expect(screen.getAllByRole("option")[1]).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(dialogo, { key: "Enter" });

    await waitFor(() =>
      expect(onSelecionar).toHaveBeenCalledWith({ codigo: "1-0002", nome: "MARIA SILVA", documento: "12345678901", telefone: "11999998888", status_credito: "B", obs: undefined }),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("erro da API vira toast e lista vazia", async () => {
    fetchMock.mockImplementation(rotear({ "POST /api/pdv/cliente/consultar": () => jsonResponse({ success: false, statusCode: 400, error: "Informe ao menos um filtro" }, 400) }));
    renderComQuery(<BuscaClienteDialog open onOpenChange={vi.fn()} onSelecionar={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText("Ex.: SILVA"), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: /Buscar/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Informe ao menos um filtro"));
  });
});
