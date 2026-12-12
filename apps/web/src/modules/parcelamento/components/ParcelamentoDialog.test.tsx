import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderComQuery } from "@/test/render";
import type { FormaPagamento } from "@/modules/pagamentos/api/tipos";
import { ParcelamentoDialog } from "./ParcelamentoDialog";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));
vi.mock("@/shared/http/api-client", () => ({ apiClient: api }));
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

// Contratos de outros agentes: mockados (os esqueletos retornam null).
vi.mock("@/modules/liberacao/components/SenhaLiberacaoDialog", () => ({
  SenhaLiberacaoDialog: (p: { open: boolean; codigoOperacao: number; onLiberado: (r: { idLiberacao: number | null; codigoOperadorLiberou: number }) => void }) =>
    p.open ? (
      <button type="button" onClick={() => p.onLiberado({ idLiberacao: 77, codigoOperadorLiberou: 3 })}>
        senha-ok-{p.codigoOperacao}
      </button>
    ) : null,
}));
vi.mock("@/modules/cliente/components/BuscaClienteDialog", () => ({
  BuscaClienteDialog: (p: { open: boolean; onSelecionar: (c: { codigo: string; nome: string; documento: string; telefone: string }) => void }) =>
    p.open ? (
      <button type="button" onClick={() => p.onSelecionar({ codigo: "1-0042", nome: "JOSE DONO", documento: "123", telefone: "" })}>
        escolher-dono
      </button>
    ) : null,
}));

const forma = (codigo: number, descricao = "CREDIARIO"): FormaPagamento => ({
  codigoFormaPagto: codigo,
  descricao,
  permitir_troco: "N",
  ativa_cliente_venda: "N",
  favorito: "N",
  escondido: "N",
  ordem: 1,
});

const PRAZO = { prazo: 30, qtde_parcelas: 1, data_hoje: "2026-12-10T00:00:00" };
const CREDITO_OK = { success: true, statuscode: 200, msgerro: "", data: { autorizado: true, precisa_confirmacao: false, codigo_credito: 0, mensagem: "", mensagens_detalhe: [] } };
const CONTA = {
  codigo_contabanco: 9,
  str_codigoconta: "CC-1",
  str_agencia: "0001",
  str_agencia_digito: "9",
  str_conta: "0000012345",
  str_conta_digito: "5",
  str_codigobanco: "001",
  str_nomebanco: "BANCO DO BRASIL",
  str_comp: "018",
  str_c1: "6",
};

function rotearGet(contas: unknown[] = []) {
  api.get.mockImplementation(async (path: string) => {
    if (path === "/bancos") return [{ str_codigobanco: "001", str_nomebanco: "BANCO DO BRASIL" }];
    if (path === "/contas_bancarias") return { success: true, data: { total: 1, contas_bancarias: [{ codigo_contabanco: 7, descricao_completa: "CAIXA 7" }] } };
    if (path.startsWith("/cliente/contasbancarias")) return contas;
    throw new Error(`get inesperado ${path}`);
  });
}

function abrir(codigo: number, extra: Partial<Parameters<typeof ParcelamentoDialog>[0]> = {}) {
  const onConfirmar = vi.fn();
  renderComQuery(
    <ParcelamentoDialog
      open
      onOpenChange={vi.fn()}
      forma={forma(codigo)}
      restanteCentavos={30000}
      totalCentavos={30000}
      dadosPrazo={PRAZO}
      cliente={{ codigo: "1-0001", nome: "MARIA" }}
      nControleCaixa={346}
      nCodigoCupom={12}
      onConfirmar={onConfirmar}
      {...extra}
    />,
  );
  return { onConfirmar };
}

/** Passo 1 (Enter no valor pré-preenchido) → passo 2 → passo 3. */
function irParaParcelas() {
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: /Próximo/ }));
}

beforeEach(() => {
  vi.clearAllMocks();
  api.post.mockReset();
  rotearGet();
});

describe("ParcelamentoDialog", () => {
  it("prazo 3x com entrada: verifica o crédito e devolve o bloco parcelamento", async () => {
    api.post.mockResolvedValue(CREDITO_OK);
    const { onConfirmar } = abrir(5);

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Enter" });
    fireEvent.click(screen.getByLabelText("Ativar entrada"));
    fireEvent.change(screen.getByLabelText("Prazo entrada (dias)"), { target: { value: "5" } });
    expect(screen.getByLabelText("Data entrada")).toHaveValue("2026-12-15");
    fireEvent.click(screen.getByRole("button", { name: /Próximo/ }));

    fireEvent.change(screen.getByLabelText("Qtde parcelas"), { target: { value: "3" } });
    expect(screen.getByLabelText("1º vencimento")).toHaveValue("2027-01-09");
    expect(screen.getByTestId("previa-parcelas")).toHaveTextContent("1x de R$ 75,00");
    fireEvent.click(screen.getByRole("button", { name: /Confirmar/ }));

    await waitFor(() => expect(onConfirmar).toHaveBeenCalled());
    expect(api.post).toHaveBeenCalledWith(
      "/venda/formapagto/credito/verificar",
      expect.objectContaining({ str_codigocliente: "1-0001", n_cod_forma_pagto: 5, valor_validar: 300, qtdade_parcelas_forma_pagto: 3, n_controlecaixa: 346, n_codigocupom: 12, foi_digitado_senha_liberacao_credito: false }),
    );
    expect(onConfirmar).toHaveBeenCalledWith({
      valor: 300,
      parcelamento: {
        FoiInformado: true,
        AtivarEntrada: true,
        PrazoDiasEntrada: 5,
        DataEntradaISO: "2026-12-15T00:00:00",
        Parcelas: 3,
        PrazoDias: 30,
        DataVencimento: "2027-01-09T00:00:00",
        ManterMesmoDiaMes: false,
      },
    });
  });

  it("cheque com 1 conta: preenche a conta, calcula o C3 e manda banco + cheque", async () => {
    rotearGet([CONTA]);
    api.post.mockResolvedValue(CREDITO_OK);
    const { onConfirmar } = abrir(2, { forma: forma(2, "CHEQUE") });
    irParaParcelas();

    await waitFor(() => expect(screen.getByLabelText("Banco")).toHaveValue("001"));
    expect(api.get).toHaveBeenCalledWith("/cliente/contasbancarias?codigo_cliente=1-0001");
    expect(screen.getByText("Selecionado")).toBeInTheDocument();
    const numero = screen.getByLabelText("Nº cheque");
    fireEvent.change(numero, { target: { value: "42" } });
    fireEvent.blur(numero);
    expect(screen.getByLabelText("C3")).toHaveValue("6");

    fireEvent.click(screen.getByRole("button", { name: /Confirmar/ }));
    await waitFor(() => expect(onConfirmar).toHaveBeenCalled());
    const dados = onConfirmar.mock.calls[0]![0];
    expect(dados.banco).toEqual({ CodContaBancaria: 0, CodigoConta: "CC-1", CodigoBanco: "001", Agencia: "0001", Digito: "9" });
    expect(dados.cheque).toEqual({ C1: "6", Conta: "0000012345", C2: "5", Comp: "018", NumeroCheque: "000042", C3: "6", StatusConta: "BROWSE", ClienteDonoCH: "" });
  });

  it("cheque incompleto não verifica o crédito", async () => {
    const { onConfirmar } = abrir(2, { forma: forma(2, "CHEQUE") });
    irParaParcelas();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith("/cliente/contasbancarias?codigo_cliente=1-0001"));
    fireEvent.click(screen.getByRole("button", { name: /Confirmar/ }));
    expect(toast.error).toHaveBeenCalledWith("Dados do cheque incompletos", expect.anything());
    expect(api.post).not.toHaveBeenCalled();
    expect(onConfirmar).not.toHaveBeenCalled();
  });

  it("cheque de terceiro: busca o dono e carrega as contas dele", async () => {
    rotearGet([CONTA]);
    abrir(3, { forma: forma(3, "CHEQUE TERCEIRO") });
    irParaParcelas();
    fireEvent.click(screen.getByRole("button", { name: /Buscar/ }));
    // Os diálogos consumidos aparecem fora do diálogo modal (aria-hidden): busca por texto.
    fireEvent.click(screen.getByText("escolher-dono"));
    expect(await screen.findByText("JOSE DONO")).toBeInTheDocument();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith("/cliente/contasbancarias?codigo_cliente=1-0042"));
  });

  it("restrição de crédito liberada por senha: reverifica com o id_liberacao e o devolve", async () => {
    api.post
      .mockResolvedValueOnce({ ...CREDITO_OK, data: { ...CREDITO_OK.data, autorizado: false, precisa_confirmacao: true, mensagem: "Limite excedido", mensagens_detalhe: ["Limite R$ 100,00"] } })
      .mockResolvedValueOnce(CREDITO_OK);
    const { onConfirmar } = abrir(5);
    irParaParcelas();
    fireEvent.click(screen.getByRole("button", { name: /Confirmar/ }));

    expect(await screen.findByText("Limite R$ 100,00")).toBeInTheDocument();
    expect(onConfirmar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Liberar mediante senha/ }));
    fireEvent.click(await screen.findByText("senha-ok-26"));

    await waitFor(() => expect(onConfirmar).toHaveBeenCalled());
    expect(api.post).toHaveBeenLastCalledWith(
      "/venda/formapagto/credito/verificar",
      expect.objectContaining({ id_liberacao: "77", foi_digitado_senha_liberacao_credito: true, foi_digitado_senha_liberacao_credito_fp: true }),
    );
    expect(onConfirmar.mock.calls[0]![0].idLiberacao).toBe("77");
  });

  it("crédito não autorizado mostra o motivo e não confirma", async () => {
    api.post.mockResolvedValue({ ...CREDITO_OK, data: { ...CREDITO_OK.data, autorizado: false, precisa_confirmacao: false, mensagem: "Cliente bloqueado" } });
    const { onConfirmar } = abrir(5);
    irParaParcelas();
    fireEvent.click(screen.getByRole("button", { name: /Confirmar/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Crédito não autorizado: Cliente bloqueado"));
    expect(onConfirmar).not.toHaveBeenCalled();
  });

  it("forma 4 exige a conta da empresa; manter mesmo dia só com prazo 30", async () => {
    api.post.mockResolvedValue(CREDITO_OK);
    const { onConfirmar } = abrir(4, { forma: forma(4, "BOLETO") });
    irParaParcelas();
    const confirmar = screen.getByRole("button", { name: /Confirmar/ });
    expect(confirmar).toBeDisabled();
    await waitFor(() => expect(screen.getByRole("option", { name: "CAIXA 7" })).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText(/Conta bancária/), { target: { value: "7" } });
    fireEvent.click(screen.getByLabelText("Manter sempre o mesmo dia do mês"));
    fireEvent.click(confirmar);
    await waitFor(() => expect(onConfirmar).toHaveBeenCalled());
    const dados = onConfirmar.mock.calls[0]![0];
    expect(dados.banco).toEqual({ CodContaBancaria: 7 });
    expect(dados.parcelamento.ManterMesmoDiaMes).toBe(true);

    fireEvent.change(screen.getByLabelText("Prazo (dias)"), { target: { value: "28" } });
    expect(screen.getByLabelText("Manter sempre o mesmo dia do mês")).toBeDisabled();
    expect(screen.getByLabelText("Manter sempre o mesmo dia do mês")).not.toBeChecked();
  });

  it("Esc volta um passo", () => {
    abrir(5);
    irParaParcelas();
    expect(screen.getByLabelText("Qtde parcelas")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.getByLabelText("Ativar entrada")).toBeInTheDocument();
  });

  it("valor acima do restante sem troco bloqueia o avanço", () => {
    abrir(5);
    const dialogo = screen.getByRole("dialog");
    for (const k of ["9", "9", "9", "9", "9"]) fireEvent.keyDown(dialogo, { key: k });
    expect(screen.getByText("Troco não permitido")).toBeInTheDocument();
    fireEvent.keyDown(dialogo, { key: "Enter" });
    expect(screen.queryByLabelText("Ativar entrada")).not.toBeInTheDocument();
  });
});
