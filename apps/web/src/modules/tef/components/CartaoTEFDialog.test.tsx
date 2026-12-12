import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { AGENTE, adiado, ambienteTef, json, renderTef, semEsperas } from "../test-utils";
import { listarRegistrosPendentes, salvarRegistroPendente } from "../lib/registro-pendente";
import { CartaoTEFDialog } from "./CartaoTEFDialog";

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

beforeEach(() => {
  vi.clearAllMocks();
  semEsperas();
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

const APROVADA = {
  success: true,
  isApproved: true,
  status: "FINISHED",
  charge: { nsu: "777", amount: 2550, authorizationCode: "AUT1", brand: "VISA", installmentNumber: 1, merchantReceipt: ["VIA LOJA"] },
};
const FINALIZAR_OK = { success: true, statuscode: 200, msgerro: "", N_ControleCaixa: 5, N_CodigoCupom: 10, CodigoLoja: 1, transacao_aprovada: true };
const FINALIZAR_ERRO = { success: false, statuscode: 409, msgerro: "Venda não está aberta" };

const R_AUT = `POST ${AGENTE}/charge/authorization`;
const R_CONF = `GET ${AGENTE}/charge/confirmation/777`;
const R_FIN = "POST /api/pdv/venda/tef/finalizar-transacao";
const R_EVT = "POST /api/pdv/tef/eventos";

function abrir(rotas: Parameters<typeof ambienteTef>[0] = {}) {
  const amb = ambienteTef({
    [R_AUT]: () => json(APROVADA),
    [R_CONF]: () => json({ confirmed: true, success: true }),
    [R_FIN]: () => json(FINALIZAR_OK),
    ...rotas,
  });
  vi.stubGlobal("fetch", vi.fn(amb.fetchImpl));
  const onPagamentoRegistrado = vi.fn();
  const onOpenChange = vi.fn();
  renderTef(<CartaoTEFDialog open onOpenChange={onOpenChange} valorRestante={25.5} valorTotalVenda={40} onPagamentoRegistrado={onPagamentoRegistrado} />);
  return { amb, onPagamentoRegistrado, onOpenChange };
}

/** Pinpad conectado → Confirma (valor) → Débito → Finalizar. */
async function cobrarNoDebito() {
  await screen.findByText("Pinpad PPC930 conectado");
  expect(screen.getByTestId("valor-tef")).toHaveTextContent("R$ 25,50");
  fireEvent.click(screen.getByRole("button", { name: /Confirma/ }));
  fireEvent.click(screen.getByRole("radio", { name: /Débito/ }));
  fireEvent.click(screen.getByRole("button", { name: /Finalizar/ }));
}

describe("CartaoTEFDialog", () => {
  it("cobrança aprovada, confirmada e registrada: fecha e avisa", async () => {
    const { amb, onPagamentoRegistrado, onOpenChange } = abrir();
    await cobrarNoDebito();
    await waitFor(() => expect(onPagamentoRegistrado).toHaveBeenCalledTimes(1));
    expect(onOpenChange).toHaveBeenCalledWith(false);

    expect(amb.chamadasDe(R_AUT)[0]!.body).toEqual({ amount: 2550, paymentType: "Debit", installmentType: "None", installmentNumber: 1 });
    expect(amb.chamadasDe(R_CONF)).toHaveLength(1);
    const fin = amb.chamadasDe(R_FIN);
    expect(fin).toHaveLength(1);
    expect(fin[0]!.body).toMatchObject({
      N_ControleCaixa: 5,
      N_CodigoCupom: 10,
      CodigoLoja: 1,
      origem_venda: "PDV",
      valor: 25.5,
      tef_nsu: "777",
      tef_cod_autorizacao: "AUT1",
      tef_bandeira: "VISA",
      tef_tipo_transacao: "DEBITO",
      tef_qtd_parcelas: 1,
      tef_payload: APROVADA,
    });
    // A confirmação no agente vem ANTES do registro no backend.
    expect(amb.chamadas.findIndex((c) => c.chave === R_CONF)).toBeLessThan(amb.chamadas.findIndex((c) => c.chave === R_FIN));
    expect(listarRegistrosPendentes()).toEqual([]);
    expect(toast.success).toHaveBeenCalledWith("Pagamento TEF registrado!");
  });

  it("parcelado loja: passo de parcelas e tipo CREDITO_PARCELADO_LOJA", async () => {
    const { amb, onPagamentoRegistrado } = abrir();
    await screen.findByText("Pinpad PPC930 conectado");
    const dialogo = screen.getByRole("dialog");
    fireEvent.keyDown(dialogo, { key: "Enter" });
    fireEvent.keyDown(dialogo, { key: "3" });
    fireEvent.keyDown(dialogo, { key: "Enter" });
    fireEvent.keyDown(dialogo, { key: "3" });
    expect(screen.getByTestId("parcelas-tef")).toHaveTextContent("3x");
    fireEvent.keyDown(dialogo, { key: "Enter" });
    await waitFor(() => expect(onPagamentoRegistrado).toHaveBeenCalled());
    expect(amb.chamadasDe(R_AUT)[0]!.body).toEqual({ amount: 2550, paymentType: "Credit", installmentType: "Merchant", installmentNumber: 3 });
    expect(amb.chamadasDe(R_FIN)[0]!.body).toMatchObject({ tef_tipo_transacao: "CREDITO_PARCELADO_LOJA" });
  });

  it("troco não permitido bloqueia valor acima do restante", async () => {
    const amb = ambienteTef();
    vi.stubGlobal("fetch", vi.fn(amb.fetchImpl));
    renderTef(<CartaoTEFDialog open onOpenChange={vi.fn()} valorRestante={10} valorTotalVenda={10} permitirTroco="N" onPagamentoRegistrado={vi.fn()} />);
    await screen.findByText("Pinpad PPC930 conectado");
    for (const t of ["2", "0", "0", "0"]) fireEvent.click(screen.getByRole("button", { name: t }));
    expect(screen.getByText("Troco não permitido")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Confirma/ })).toBeDisabled();
  });

  it("aprovada mas o registro falha: NÃO fecha, guarda o NSU e 'tentar de novo' registra (idempotente)", async () => {
    let falhar = true;
    const { amb, onPagamentoRegistrado, onOpenChange } = abrir({ [R_FIN]: () => json(falhar ? FINALIZAR_ERRO : FINALIZAR_OK, falhar ? 409 : 200) });
    await cobrarNoDebito();

    const painel = await screen.findByTestId("pendente-registro");
    expect(painel).toHaveTextContent("Aprovado no cartão, pendente de registro");
    expect(painel).toHaveTextContent("777");
    expect(painel).toHaveTextContent("Venda não está aberta");
    expect(amb.chamadasDe(R_FIN)).toHaveLength(3); // retentativas automáticas
    expect(onPagamentoRegistrado).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(listarRegistrosPendentes()).toMatchObject([{ nsu: "777", confirmadoNoAgente: true }]);

    // Esc não fecha nesse estado.
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onOpenChange).not.toHaveBeenCalledWith(false);

    falhar = false;
    fireEvent.click(within(painel).getByRole("button", { name: /Tentar registrar de novo/ }));
    await waitFor(() => expect(onPagamentoRegistrado).toHaveBeenCalledTimes(1));
    expect(amb.chamadasDe(R_AUT)).toHaveLength(1); // não cobrou de novo
    expect(amb.chamadasDe(R_CONF)).toHaveLength(1); // já estava confirmada
    const corpos = amb.chamadasDe(R_FIN).map((c) => c.body);
    expect(new Set(corpos.map((b) => JSON.stringify(b))).size).toBe(1); // mesmo corpo (mesmo NSU) em todas
    expect(listarRegistrosPendentes()).toEqual([]);
  });

  it("aprovada mas o registro falha: 'desfazer' cancela no cartão e registra o evento", async () => {
    const { amb, onPagamentoRegistrado } = abrir({
      [R_FIN]: () => json(FINALIZAR_ERRO, 409),
      [`GET ${AGENTE}/charge/cancelation/by-id/777`]: () => json({ status: "FINISHED", canceled: true, charge: { nsu: "777", isCanceled: true } }),
    });
    await cobrarNoDebito();
    const painel = await screen.findByTestId("pendente-registro");
    fireEvent.click(within(painel).getByRole("button", { name: /Desfazer no cartão/ }));

    await screen.findByText("Transação desfeita. Nenhum valor ficou cobrado no cartão.");
    expect(amb.chamadasDe(`GET ${AGENTE}/charge/cancelation/by-id/777`)).toHaveLength(1);
    const evt = amb.chamadasDe(R_EVT);
    expect(evt).toHaveLength(1);
    expect(evt[0]!.body).toMatchObject({
      tipo_evento: "CANCELAMENTO",
      origem: "CHECKOUT",
      sucesso: true,
      tef_nsu: "777",
      valor: 25.5,
      N_ControleCaixa: 5,
      N_CodigoCupom: 10,
      codigo_terminal: 7,
      CodigoLoja: 1,
    });
    expect(listarRegistrosPendentes()).toEqual([]);
    expect(onPagamentoRegistrado).not.toHaveBeenCalled();
    expect(screen.getByTestId("valor-tef")).toBeInTheDocument(); // voltou ao início
  });

  it("confirmação no pinpad falha: não registra pagamento não confirmado; desfazer usa reversal", async () => {
    const { amb } = abrir({
      [R_CONF]: () => json({ errors: [{ message: "Pinpad ocupado" }] }, 500),
      [`GET ${AGENTE}/charge/reversal/by-nsu/777`]: () => json({ status: "FINISHED", canceled: true }),
    });
    await cobrarNoDebito();
    const painel = await screen.findByTestId("pendente-registro");
    expect(painel).toHaveTextContent("Não foi possível confirmar no pinpad");
    expect(amb.chamadasDe(R_FIN)).toHaveLength(0);
    expect(listarRegistrosPendentes()).toMatchObject([{ nsu: "777", confirmadoNoAgente: false }]);

    fireEvent.click(within(painel).getByRole("button", { name: /Desfazer no cartão/ }));
    await screen.findByText("Transação desfeita. Nenhum valor ficou cobrado no cartão.");
    expect(amb.chamadasDe(`GET ${AGENTE}/charge/reversal/by-nsu/777`)).toHaveLength(1);
    expect(amb.chamadasDe(R_EVT)[0]!.body).toMatchObject({ tipo_evento: "DESFAZIMENTO", origem: "CHECKOUT", sucesso: true, tef_nsu: "777" });
  });

  it("duplo clique / Enter repetido não cobra 2×", async () => {
    const resposta = adiado<Response>();
    const { amb, onPagamentoRegistrado } = abrir({ [R_AUT]: () => resposta.promise });
    await screen.findByText("Pinpad PPC930 conectado");
    fireEvent.click(screen.getByRole("button", { name: /Confirma/ }));
    fireEvent.click(screen.getByRole("radio", { name: /Débito/ }));
    const finalizar = screen.getByRole("button", { name: /Finalizar/ });
    fireEvent.click(finalizar);
    fireEvent.click(finalizar);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Enter" });
    await waitFor(() => expect(amb.chamadasDe(R_AUT)).toHaveLength(1));
    expect(screen.getByRole("button", { name: /Finalizar/ })).toBeDisabled();

    resposta.resolver(json(APROVADA));
    await waitFor(() => expect(onPagamentoRegistrado).toHaveBeenCalledTimes(1));
    expect(amb.chamadasDe(R_AUT)).toHaveLength(1);
    expect(amb.chamadasDe(R_FIN)).toHaveLength(1);
  });

  it("recusa no cartão: mostra o erro e continua aberto, sem registrar nada", async () => {
    const { amb, onPagamentoRegistrado } = abrir({ [R_AUT]: () => json({ success: false, status: "FINISHED", errors: [{ message: "Saldo insuficiente" }] }) });
    await cobrarNoDebito();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Saldo insuficiente"));
    expect(amb.chamadasDe(R_FIN)).toHaveLength(0);
    expect(onPagamentoRegistrado).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Finalizar/ })).toBeEnabled();
  });

  it("pendências do agente aparecem antes da cobrança; desfazer registra evento e libera", async () => {
    let pendentes = [{ nsu: "555", amount: 1000, brand: "MASTER", paymentType: "Credit", installmentNumber: 1 }];
    const { amb } = abrir({
      [`GET ${AGENTE}/charge/pending`]: () => json({ success: true, charges: pendentes }),
      [`GET ${AGENTE}/charge/reversal/by-nsu/555`]: () => {
        pendentes = [];
        return json({ status: "FINISHED", canceled: true });
      },
    });
    const bloco = await screen.findByTestId("pendentes-antes-cobranca");
    expect(screen.queryByTestId("valor-tef")).not.toBeInTheDocument();
    fireEvent.click(within(bloco).getByRole("button", { name: "Desfazer 555" }));
    fireEvent.click(await screen.findByRole("button", { name: "Sim, desfazer" }));

    await screen.findByTestId("valor-tef");
    expect(amb.chamadasDe(R_EVT)[0]!.body).toMatchObject({ tipo_evento: "DESFAZIMENTO", origem: "CHECKOUT", sucesso: true, tef_nsu: "555", valor: 10, N_CodigoCupom: 10 });
  });

  it("pendência confirmada também é registrada", async () => {
    let pendentes = [{ nsu: "556", amount: 500 }];
    const { amb } = abrir({
      [`GET ${AGENTE}/charge/pending`]: () => json({ success: true, charges: pendentes }),
      [`GET ${AGENTE}/charge/confirmation/556`]: () => {
        pendentes = [];
        return json({ confirmed: true, success: true });
      },
    });
    const bloco = await screen.findByTestId("pendentes-antes-cobranca");
    fireEvent.click(within(bloco).getByRole("button", { name: "Confirmar 556" }));
    fireEvent.click(await screen.findByRole("button", { name: "Sim, confirmar" }));
    await screen.findByTestId("valor-tef");
    expect(amb.chamadasDe(R_EVT)[0]!.body).toMatchObject({ tipo_evento: "CONFIRMACAO", origem: "CHECKOUT", sucesso: true, tef_nsu: "556", valor: 5 });
  });

  it("aprovação não registrada de uma abertura anterior volta primeiro (não deixa cobrar de novo)", async () => {
    salvarRegistroPendente({
      versao: 1,
      criadoEm: "2026-12-10T10:00:00Z",
      nsu: "777",
      confirmadoNoAgente: true,
      requisicao: { N_ControleCaixa: 5, N_CodigoCupom: 10, CodigoLoja: 1, valor: 25.5, tef_nsu: "777", tef_tipo_transacao: "DEBITO", tef_payload: APROVADA },
    });
    const { amb, onPagamentoRegistrado } = abrir();
    const painel = await screen.findByTestId("pendente-registro");
    expect(screen.queryByTestId("valor-tef")).not.toBeInTheDocument();
    fireEvent.click(within(painel).getByRole("button", { name: /Tentar registrar de novo/ }));
    await waitFor(() => expect(onPagamentoRegistrado).toHaveBeenCalledTimes(1));
    expect(amb.chamadasDe(R_AUT)).toHaveLength(0);
    expect(amb.chamadasDe(R_FIN)[0]!.body).toMatchObject({ tef_nsu: "777", valor: 25.5 });
  });

  it("perda de comunicação durante a cobrança: consulta as pendências", async () => {
    let n = 0;
    const { amb } = abrir({
      [R_AUT]: () => (++n === 1 ? json({ success: true, status: "PROCESSING_ONLINE" }) : Promise.reject(new TypeError("Failed to fetch"))),
    });
    await cobrarNoDebito();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Consulte as transações pendentes/)));
    await waitFor(() => expect(amb.chamadasDe(`GET ${AGENTE}/charge/pending`).length).toBeGreaterThanOrEqual(2));
    expect(amb.chamadasDe(R_FIN)).toHaveLength(0);
  });
});
