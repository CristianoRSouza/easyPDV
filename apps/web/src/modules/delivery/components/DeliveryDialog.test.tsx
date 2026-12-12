import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderComQuery } from "@/test/render";
import { DeliveryDialog } from "./DeliveryDialog";

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));
vi.mock("@/shared/http/api-client", () => ({ apiClient: api }));

const CLIENTE = {
  codigoCliente: "1-0007",
  nome: "MARIA SILVA",
  endereco: "RUA A",
  numero: "10",
  bairro: "CENTRO ",
  complemento: "AP 2",
  codigoCidade: "3550308",
  cidade: "SAO PAULO",
  estado: "SP",
};

function rotas(clientes: unknown[]) {
  api.get.mockImplementation(async (caminho: string) => {
    if (caminho === "/loja/pdv") return { success: true, loja: { codigoLoja: 3, razaoSocial: "LOJA", cnpj: "1", estado: "SP", cidade: "SAO PAULO", codigocidade: "3550308" } };
    if (caminho === "/cbs/uf") return { success: true, statuscode: 200, msgerro: "", data: [{ codigo: 35, sigla: "SP", nome: "São Paulo" }] };
    if (caminho.startsWith("/cidade")) return { success: true, statuscode: 200, msgerro: "", data: [{ str_codigocidade: "3550308", str_estado: "SP", str_cidade: "SAO PAULO", str_cep: "01000000" }] };
    if (caminho === "/motoboy/lista") return { success: true, motoboys: [{ codigoFuncionario: 4, nomeCompleto: "JOÃO MOTO" }] };
    if (caminho.startsWith("/cliente/telefone")) return clientes.length ? { success: true, clientes } : { success: false, erro: "não encontrado" };
    throw new Error(`GET inesperado ${caminho}`);
  });
}

const FORMA = { codigoFormaPagto: 103, descricao: "DELIVERY", permitir_troco: "N" as const, ativa_cliente_venda: "N" as const, favorito: "N" as const, escondido: "N" as const, ordem: 1 };

function abrir(onConfirmar = vi.fn()) {
  renderComQuery(<DeliveryDialog open onOpenChange={vi.fn()} forma={FORMA} valorInicialCentavos={4500} restanteCentavos={4500} onConfirmar={onConfirmar} />);
  return onConfirmar;
}

const teclas = (alvo: HTMLElement, ks: string[]) => ks.forEach((key) => fireEvent.keyDown(alvo, { key }));

beforeEach(() => vi.clearAllMocks());

describe("DeliveryDialog", () => {
  it("valor → telefone com 1 cliente → endereço → entrega → observação → bloco completo", async () => {
    rotas([CLIENTE]);
    const onConfirmar = abrir();

    // Passo Valor: Enter aceita o restante pré-preenchido.
    expect(screen.getByTestId("visor-valor")).toHaveTextContent("45,00");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Enter" });

    const tel = await screen.findByLabelText("Telefone");
    fireEvent.change(tel, { target: { value: "11923456789" } });
    expect(tel).toHaveValue("(11) 92345-6789");
    fireEvent.keyDown(tel, { key: "Enter" });

    // Endereço preenchido e só leitura (BROWSE).
    const nome = await screen.findByLabelText("Nome do cliente *");
    expect(nome).toHaveValue("MARIA SILVA");
    expect(nome).toBeDisabled();
    expect(toast.success).toHaveBeenCalledWith("Cliente encontrado", { description: "MARIA SILVA" });
    fireEvent.click(screen.getByRole("button", { name: /Próximo/ }));

    // Entrega: taxa 5,00, dinheiro, paga 100,00, motoboy.
    teclas(await screen.findByRole("textbox", { name: "Taxa de entrega" }), ["5", "0", "0"]);
    fireEvent.click(screen.getByRole("button", { name: /Dinheiro/ }));
    teclas(screen.getByRole("textbox", { name: "Valor a pagar na entrega" }), ["1", "0", "0", "0", "0"]);
    expect(screen.getByTestId("troco-entrega")).toHaveTextContent("R$ 50,00");
    await screen.findByRole("option", { name: "JOÃO MOTO" });
    fireEvent.change(screen.getByLabelText("Motoboy"), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: /Próximo/ }));

    fireEvent.change(await screen.findByLabelText("Observação"), { target: { value: "tocar campainha" } });
    fireEvent.click(screen.getByRole("button", { name: /Confirmar/ }));

    await waitFor(() => expect(onConfirmar).toHaveBeenCalledTimes(1));
    expect(onConfirmar).toHaveBeenCalledWith({
      valor: 45,
      delivery: {
        FoiInformado: true,
        Observacao: "tocar campainha",
        FormaPagtoTexto: "DINHEIRO",
        ValorParaTroco: 50,
        TaxaEntrega: 5,
        ValorPago: 100,
        CodigoMotoboy: 4,
        StatusCliente: "BROWSE",
        CodigoCliente: "1-0007",
        NomeCliente: "MARIA SILVA",
        CodigoCidade: "3550308",
        Endereco: "RUA A",
        Bairro: "CENTRO",
        Complemento: "AP 2",
        Telefone: "11923456789",
        NumeroEndereco: "10",
        CodigoLoja: 3,
      },
    });
    expect(api.get).toHaveBeenCalledWith("/cliente/telefone?telefone=11923456789");
  });

  it("sem cliente: cadastro novo exige os obrigatórios e vai como INSERT", async () => {
    rotas([]);
    const onConfirmar = abrir();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Enter" });
    const tel = await screen.findByLabelText("Telefone");
    fireEvent.change(tel, { target: { value: "1123456789" } });
    fireEvent.click(screen.getByRole("button", { name: /Buscar cliente/ }));

    const nome = await screen.findByLabelText("Nome do cliente *");
    expect(nome).toBeEnabled();
    expect(toast.info).toHaveBeenCalledWith("Nenhum cliente encontrado", expect.anything());
    fireEvent.click(screen.getByRole("button", { name: /Próximo/ }));
    expect(toast.error).toHaveBeenCalledWith("Campos obrigatórios", { description: "Preencha: Nome, Endereço, Número, Bairro" });

    fireEvent.change(nome, { target: { value: "JOSE" } });
    fireEvent.change(screen.getByLabelText("Endereço *"), { target: { value: "RUA B" } });
    fireEvent.change(screen.getByLabelText("Número *"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Bairro *"), { target: { value: "VILA" } });
    // UF/cidade vêm da loja.
    await waitFor(() => expect(screen.getByLabelText("Cidade")).toHaveValue("3550308"));
    fireEvent.click(screen.getByRole("button", { name: /Próximo/ }));
    fireEvent.click(await screen.findByRole("button", { name: /PIX/ }));
    fireEvent.click(screen.getByRole("button", { name: /Próximo/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Confirmar/ }));

    await waitFor(() => expect(onConfirmar).toHaveBeenCalled());
    expect(onConfirmar.mock.calls[0]![0].delivery).toMatchObject({
      StatusCliente: "INSERT",
      CodigoCliente: "",
      NomeCliente: "JOSE",
      FormaPagtoTexto: "PIX",
      ValorPago: 0,
      Telefone: "1123456789",
      CodigoCidade: "3550308",
    });
  });

  it("vários clientes: passo de seleção e Esc volta um passo", async () => {
    rotas([CLIENTE, { ...CLIENTE, codigoCliente: "1-0008", nome: "MARIA SOUZA", endereco: "RUA C" }]);
    abrir();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Enter" });
    const tel = await screen.findByLabelText("Telefone");
    fireEvent.change(tel, { target: { value: "11923456789" } });
    fireEvent.keyDown(tel, { key: "Enter" });

    fireEvent.click(await screen.findByRole("button", { name: /MARIA SOUZA/ }));
    expect(await screen.findByLabelText("Endereço *")).toHaveValue("RUA C");

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(await screen.findByText("Selecionar cliente")).toBeInTheDocument();
  });

  it("forma sem troco bloqueia valor acima do restante", () => {
    rotas([]);
    abrir();
    const dialogo = screen.getByRole("dialog");
    teclas(dialogo, ["9", "9", "0", "0", "0"]);
    expect(screen.getByRole("alert")).toHaveTextContent("Troco não permitido");
    fireEvent.keyDown(dialogo, { key: "Enter" });
    expect(screen.queryByLabelText("Telefone")).not.toBeInTheDocument();
  });
});
