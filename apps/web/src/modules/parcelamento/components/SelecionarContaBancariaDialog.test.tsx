import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SelecionarContaBancariaDialog } from "./SelecionarContaBancariaDialog";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));
vi.mock("@/shared/http/api-client", () => ({ apiClient: api }));
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const conta = (n: number) => ({
  codigo_contabanco: n,
  str_codigoconta: `CC-${n}`,
  str_agencia: "0001",
  str_agencia_digito: "9",
  str_conta: `000000000${n}`,
  str_conta_digito: "1",
  str_codigobanco: "001",
  str_nomebanco: `BANCO ${n}`,
  str_comp: "018",
  str_c1: "6",
});

function abrir(contas = [conta(1), conta(2), conta(3)]) {
  const p = { onSelecionar: vi.fn(), onNovaConta: vi.fn(), onOpenChange: vi.fn() };
  render(<SelecionarContaBancariaDialog open contas={contas} codigoCliente="1-0001" nomeCliente="MARIA" {...p} />);
  return p;
}

beforeEach(() => vi.clearAllMocks());

describe("SelecionarContaBancariaDialog", () => {
  it("↓ + Enter escolhe a segunda conta", () => {
    const p = abrir();
    expect(screen.getByText("1-0001 - MARIA")).toBeInTheDocument();
    const dialogo = screen.getByRole("dialog");
    fireEvent.keyDown(dialogo, { key: "ArrowDown" });
    fireEvent.keyDown(dialogo, { key: "Enter" });
    expect(p.onSelecionar).toHaveBeenCalledWith(expect.objectContaining({ codigo_contabanco: 2 }));
    expect(p.onOpenChange).toHaveBeenCalledWith(false);
  });

  it("o último item é incluir nova conta", () => {
    const p = abrir([conta(1)]);
    const dialogo = screen.getByRole("dialog");
    fireEvent.keyDown(dialogo, { key: "ArrowDown" });
    fireEvent.keyDown(dialogo, { key: "ArrowDown" });
    fireEvent.keyDown(dialogo, { key: "Enter" });
    expect(p.onNovaConta).toHaveBeenCalled();
  });

  it("excluir com 2 contas: confirma, chama a API e escolhe a restante", async () => {
    api.post.mockResolvedValue({ success: true, statuscode: 200, msgerro: "" });
    const p = abrir([conta(1), conta(2)]);
    fireEvent.click(screen.getByRole("button", { name: "Excluir conta CC-1" }));
    fireEvent.click(await screen.findByRole("button", { name: "Excluir conta" }));
    await waitFor(() => expect(p.onSelecionar).toHaveBeenCalledWith(expect.objectContaining({ codigo_contabanco: 2 })));
    expect(api.post).toHaveBeenCalledWith("/cliente/contabancaria/delete", { STR_CODIGOCONTA: "CC-1" });
    expect(toast.success).toHaveBeenCalled();
  });

  it("falha na exclusão mostra a mensagem da API", async () => {
    api.post.mockResolvedValue({ success: false, statuscode: 409, msgerro: "Conta em uso" });
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Excluir conta CC-3" }));
    fireEvent.click(await screen.findByRole("button", { name: "Excluir conta" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Conta em uso"));
  });
});
