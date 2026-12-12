import { fireEvent, screen } from "@testing-library/react";
import { renderComQuery } from "@/test/render";
import { formaPadrao } from "@/modules/pagamentos/lib/formas";
import { CupomEspecialDialog } from "./CupomEspecialDialog";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));
vi.mock("@/shared/http/api-client", () => ({ apiClient: api }));

const FORMAS = {
  success: true,
  data: [
    { str_codigo_formapgto: "01", str_formapgto: "Dinheiro" },
    { str_codigo_formapgto: "03", str_formapgto: "Cartão de Crédito" },
    { str_codigo_formapgto: "17", str_formapgto: "PIX" },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockResolvedValue(FORMAS);
});

const forma = (permitirTroco: "S" | "N") => ({ ...formaPadrao(7, "CUPOM ESPECIAL"), permitir_troco: permitirTroco });

describe("CupomEspecialDialog", () => {
  it("valor → forma fiscal (setas + Enter duas vezes) → onConfirmar", async () => {
    const onConfirmar = vi.fn();
    renderComQuery(<CupomEspecialDialog open onOpenChange={vi.fn()} forma={forma("N")} valorInicialCentavos={5000} restanteCentavos={5000} onConfirmar={onConfirmar} />);
    const dialogo = screen.getByRole("dialog");
    expect(screen.getByTestId("visor-valor")).toHaveTextContent("50,00");
    // Primeira tecla substitui o pré-preenchido: 3, 0, 0, 0 → R$ 30,00.
    for (const key of ["3", "0", "0", "0"]) fireEvent.keyDown(dialogo, { key });
    expect(screen.getByTestId("valor-pendente")).toHaveTextContent("20,00");
    fireEvent.keyDown(dialogo, { key: "Enter" });

    expect(await screen.findByRole("option", { name: /PIX/ })).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/nfce/formapagto");
    fireEvent.keyDown(dialogo, { key: "ArrowDown" }); // 0 → 2 (PIX)
    fireEvent.keyDown(dialogo, { key: "Enter" }); // seleciona
    expect(screen.getByRole("option", { name: /PIX/ })).toHaveAttribute("aria-selected", "true");
    expect(onConfirmar).not.toHaveBeenCalled();
    fireEvent.keyDown(dialogo, { key: "Enter" }); // confirma
    expect(onConfirmar).toHaveBeenCalledWith({ valor: 30, formaFiscal: { codigo: "17", descricao: "PIX" } });
  });

  it("clique na forma e Confirma; Backspace volta ao valor", async () => {
    const onConfirmar = vi.fn();
    renderComQuery(<CupomEspecialDialog open onOpenChange={vi.fn()} forma={forma("S")} valorInicialCentavos={1000} restanteCentavos={1000} onConfirmar={onConfirmar} />);
    fireEvent.click(screen.getByRole("button", { name: /Próximo/ }));
    fireEvent.click(await screen.findByRole("option", { name: /Crédito/ }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Backspace" });
    expect(screen.getByTestId("visor-valor")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Próximo/ }));
    fireEvent.click(screen.getByRole("button", { name: /Confirma/ }));
    expect(onConfirmar).toHaveBeenCalledWith({ valor: 10, formaFiscal: { codigo: "03", descricao: "Cartão de Crédito" } });
  });

  it("forma sem troco bloqueia valor acima do restante", () => {
    renderComQuery(<CupomEspecialDialog open onOpenChange={vi.fn()} forma={forma("N")} valorInicialCentavos={1000} restanteCentavos={1000} onConfirmar={vi.fn()} />);
    const dialogo = screen.getByRole("dialog");
    for (const key of ["2", "0", "0", "0"]) fireEvent.keyDown(dialogo, { key });
    expect(screen.getByText("Troco não permitido")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Próximo/ })).toBeDisabled();
    fireEvent.keyDown(dialogo, { key: "Enter" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("erro da API → lista vazia", async () => {
    api.get.mockResolvedValue({ success: false, msgerro: "falhou" });
    renderComQuery(<CupomEspecialDialog open onOpenChange={vi.fn()} forma={forma("S")} valorInicialCentavos={1000} restanteCentavos={1000} onConfirmar={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Próximo/ }));
    expect(await screen.findByText("Nenhuma forma de pagamento fiscal cadastrada.")).toBeInTheDocument();
  });
});
