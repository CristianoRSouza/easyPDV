import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderComQuery } from "@/test/render";
import type { FormaPagamento } from "@/modules/pagamentos/api/tipos";
import { CartaoPOSDialog } from "./CartaoPOSDialog";

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));
vi.mock("@/shared/http/api-client", () => ({ apiClient: api }));

const ADQUIRENTES = [
  { str_id: "A1", str_adquirente: "CIELO", str_padrao: "N" },
  { str_id: "A2", str_adquirente: "STONE", str_padrao: "S" },
];
const BANDEIRAS = [
  { n_codigoopcartao: "10", str_descricao: "MASTERCARD" },
  { n_codigoopcartao: "12", str_descricao: "VISA" },
];
const plano = (dcp: string, parcela: string) => ({
  n_codigodcp: dcp,
  str_descricaodcp: "",
  n_parcela: parcela,
  n_tarifa: "0",
  n_tipo_calculo_d_pgto: "0",
  n_dias_pagto: "30",
  n_codigocontabanco: "1",
});
const PLANO = [plano("1", "1"), plano("2", "1"), plano("3", "2"), plano("3", "3")];

const FORMA: FormaPagamento = { codigoFormaPagto: 601, descricao: "CARTAO POS", permitir_troco: "N", ativa_cliente_venda: "N", favorito: "N", escondido: "N", ordem: 1 };

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockImplementation(async (caminho: string) => {
    if (caminho === "/adquirentecartao") return ADQUIRENTES;
    if (caminho.startsWith("/operadoracartao")) return BANDEIRAS;
    if (caminho.startsWith("/planocartao")) return PLANO;
    throw new Error(`rota inesperada ${caminho}`);
  });
});

const renderizar = (onConfirmar = vi.fn()) => {
  const onOpenChange = vi.fn();
  renderComQuery(<CartaoPOSDialog open onOpenChange={onOpenChange} forma={FORMA} restanteCentavos={15000} totalCentavos={20000} onConfirmar={onConfirmar} />);
  return { onConfirmar, onOpenChange };
};

const proximo = () => fireEvent.click(screen.getByRole("button", { name: /Próximo/ }));

describe("CartaoPOSDialog", () => {
  it("fluxo parcelado: valor → adquirente padrão → bandeira → parcelado loja → 3x → autorização", async () => {
    const { onConfirmar } = renderizar();
    const dialogo = screen.getByRole("dialog");

    // Valor pré-preenchido com o restante (R$ 150,00); a primeira tecla substitui.
    expect(screen.getByTestId("visor-valor")).toHaveTextContent("150,00");
    for (const key of ["1", "2", "0", "0", "0"]) fireEvent.keyDown(dialogo, { key });
    expect(screen.getByTestId("visor-valor")).toHaveTextContent("120,00");
    fireEvent.keyDown(dialogo, { key: "Enter" });

    // Adquirente padrão (STONE) já marcado.
    const stone = await screen.findByRole("option", { name: /STONE/ });
    await waitFor(() => expect(stone).toHaveAttribute("aria-selected", "true"));
    proximo();

    const visa = await screen.findByRole("option", { name: /VISA/ });
    fireEvent.keyDown(visa, { key: "Enter" });

    const loja = await screen.findByRole("radio", { name: /Parcelado Loja/ });
    expect(screen.getByRole("radio", { name: /Parcelado Adm/ })).toBeDisabled();
    fireEvent.click(loja);
    proximo();

    // Parcelas do plano: 2x e 3x.
    fireEvent.click(await screen.findByRole("radio", { name: /3x/ }));
    expect(screen.queryByRole("radio", { name: /4x/ })).not.toBeInTheDocument();
    proximo();

    fireEvent.change(screen.getByLabelText("CV/DOC/NSU"), { target: { value: "998877" } });
    fireEvent.change(screen.getByLabelText("Autorização *"), { target: { value: "AUT1" } });
    fireEvent.keyDown(screen.getByLabelText("Autorização *"), { key: "Enter" });

    await waitFor(() => expect(onConfirmar).toHaveBeenCalledTimes(1));
    expect(onConfirmar).toHaveBeenCalledWith({
      valor: 120,
      parcelas: 3,
      descricao: "Parcelado Loja - VISA",
      tef: {
        FoiInformado: true,
        TefPos: "1",
        Autorizacao: "AUT1",
        NSU: "998877",
        IDAdquirente: "A2",
        CodigoDCP: 3,
        CodigoOpCartao: 12,
        Adquirente: "STONE",
        Bandeira: "VISA",
        CvDocNsu: "998877",
        OpcaoPagamento: "PARCELADO_LOJA",
      },
    });
    expect(api.get).toHaveBeenCalledWith("/operadoracartao?str_id=A2");
    expect(api.get).toHaveBeenCalledWith("/planocartao?n_codigoopcartao=12&str_id=A2");
  });

  it("crédito à vista pula as parcelas; Esc volta um passo", async () => {
    const { onConfirmar } = renderizar();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Enter" });
    await waitFor(() => expect(screen.getByRole("option", { name: /STONE/ })).toHaveAttribute("aria-selected", "true"));
    proximo();
    fireEvent.click(await screen.findByRole("option", { name: /VISA/ }));
    proximo();
    const credito = await screen.findByRole("radio", { name: /^Crédito/ });
    expect(credito).toHaveAttribute("aria-checked", "true");
    proximo();
    expect(screen.getByLabelText("Autorização *")).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(await screen.findByRole("radio", { name: /^Crédito/ })).toBeInTheDocument();
    proximo();

    const confirma = screen.getByRole("button", { name: /Confirma/ });
    expect(confirma).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Autorização *"), { target: { value: "X9" } });
    fireEvent.click(confirma);
    await waitFor(() => expect(onConfirmar).toHaveBeenCalled());
    expect(onConfirmar.mock.calls[0]?.[0]).toMatchObject({ valor: 150, parcelas: 1, tef: { CodigoDCP: 2, NSU: "", OpcaoPagamento: "CREDITO" } });
  });

  it("bloqueia valor acima do restante quando a forma não permite troco", () => {
    const { onConfirmar } = renderizar();
    const dialogo = screen.getByRole("dialog");
    for (const key of ["2", "0", "0", "0", "0"]) fireEvent.keyDown(dialogo, { key });
    expect(screen.getByText("Troco não permitido")).toBeInTheDocument();
    fireEvent.keyDown(dialogo, { key: "Enter" });
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/não permite troco/));
    expect(screen.getByTestId("visor-valor")).toBeInTheDocument();
    expect(onConfirmar).not.toHaveBeenCalled();
  });
});
