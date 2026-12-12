import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { AGENTE, ambienteTef, json, renderTef, semEsperas } from "../test-utils";
import { TEFAdminDialog } from "./TEFAdminDialog";

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

beforeEach(() => {
  vi.clearAllMocks();
  semEsperas();
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

const R_EVT = "POST /api/pdv/tef/eventos";
const REIMP_OK = { success: true, statuscode: 200, msgerro: "", reimpressao_ok: true };

function abrir(rotas: Parameters<typeof ambienteTef>[0] = {}) {
  const amb = ambienteTef(rotas);
  vi.stubGlobal("fetch", vi.fn(amb.fetchImpl));
  renderTef(<TEFAdminDialog open onOpenChange={vi.fn()} />);
  return amb;
}

const eventos = (amb: ReturnType<typeof ambienteTef>) => amb.chamadasDe(R_EVT).map((c) => c.body as Record<string, unknown>);

describe("TEFAdminDialog", () => {
  it("pendentes: confirmar e desfazer passam pela confirmação e geram eventos", async () => {
    let pendentes = [
      { nsu: "101", amount: 1500, brand: "VISA", paymentType: "Debit", merchantReceipt: ["L1"] },
      { nsu: "", merchantChargeId: "X-000000202", amount: 2500, brand: "ELO", paymentType: "Credit" },
    ];
    const amb = abrir({
      [`GET ${AGENTE}/charge/pending`]: () => json({ success: true, charges: pendentes }),
      [`GET ${AGENTE}/charge/confirmation/101`]: () => {
        pendentes = pendentes.filter((p) => p.nsu !== "101");
        return json({ confirmed: true, success: true });
      },
      [`GET ${AGENTE}/charge/reversal/by-nsu/000000202`]: () => {
        pendentes = [];
        return json({ status: "FINISHED", canceled: true });
      },
    });
    await screen.findByText("Pinpad PPC930 conectado");
    fireEvent.click(screen.getByRole("menuitem", { name: /Consultar Transações Pendentes/ }));
    await screen.findByTestId("pendente-101");
    expect(screen.getByTestId("pendente-000000202")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Confirmar 101" }));
    fireEvent.click(await screen.findByRole("button", { name: "Sim, confirmar" }));
    await waitFor(() => expect(screen.queryByTestId("pendente-101")).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Desfazer 000000202" }));
    fireEvent.click(await screen.findByRole("button", { name: "Sim, desfazer" }));
    await screen.findByText("Nenhuma transação pendente.");

    expect(eventos(amb)).toMatchObject([
      { tipo_evento: "CONFIRMACAO", origem: "ADMINISTRATIVO", sucesso: true, tef_nsu: "101", valor: 15, codigo_terminal: 7, CodigoLoja: 1 },
      { tipo_evento: "DESFAZIMENTO", origem: "ADMINISTRATIVO", sucesso: true, tef_nsu: "000000202", valor: 25 },
    ]);
  });

  it("falha ao confirmar também é registrada (sucesso:false)", async () => {
    const amb = abrir({
      [`GET ${AGENTE}/charge/pending`]: () => json({ success: true, charges: [{ nsu: "303", amount: 100 }] }),
      [`GET ${AGENTE}/charge/confirmation/303`]: () => json({ errors: [{ message: "Expirada" }] }, 400),
    });
    await screen.findByText("Pinpad PPC930 conectado");
    fireEvent.click(screen.getByRole("menuitem", { name: /Consultar Transações Pendentes/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar 303" }));
    fireEvent.click(await screen.findByRole("button", { name: "Sim, confirmar" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Expirada"));
    expect(eventos(amb)[0]).toMatchObject({ tipo_evento: "CONFIRMACAO", sucesso: false, tef_nsu: "303", mensagem: "Expirada" });
  });

  it("cancelamento por NSU: 9 dígitos no agente, evento CANCELAMENTO e reimpressão", async () => {
    const amb = abrir({
      [`GET ${AGENTE}/charge/cancelation/by-id/000004567`]: () => json({ status: "FINISHED", canceled: true, charge: { nsu: "000004567", amount: 990, isCanceled: true } }),
      "POST /api/pdv/venda/tef/reimprimir-comprovante": () => json(REIMP_OK),
    });
    await screen.findByText("Pinpad PPC930 conectado");
    fireEvent.click(screen.getByRole("menuitem", { name: /Cancelamento de Transação TEF/ }));
    fireEvent.change(screen.getByLabelText("NSU da transação a cancelar"), { target: { value: "45-67" } });
    fireEvent.click(screen.getByRole("button", { name: /Cancelar transação/ }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Transação cancelada com sucesso!"));
    expect(eventos(amb)[0]).toMatchObject({ tipo_evento: "CANCELAMENTO", origem: "ADMINISTRATIVO", sucesso: true, tef_nsu: "4567", valor: 9.9 });
    expect(amb.chamadasDe("POST /api/pdv/venda/tef/reimprimir-comprovante")[0]!.body).toMatchObject({ tef_nsu: "4567" });
  });

  it("reimpressão por NSU: busca com 9 dígitos, imprime e registra o evento", async () => {
    const amb = abrir({
      [`GET ${AGENTE}/charge/by-nsu/000000012`]: () => json({ nsu: "000000012", amount: 100, merchantReceipt: ["X"] }),
      "POST /api/pdv/venda/tef/reimprimir-comprovante": () => json(REIMP_OK),
    });
    await screen.findByText("Pinpad PPC930 conectado");
    fireEvent.click(screen.getByRole("menuitem", { name: /Reimpressão/ }));
    const passo = screen.getByLabelText("NSU da transação a reimprimir").closest("div")!.parentElement!;
    for (const t of ["1", "2"]) fireEvent.click(within(passo).getByRole("button", { name: t }));
    fireEvent.click(screen.getByRole("button", { name: /^Reimprimir$/ }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Comprovante reimpresso com sucesso!"));
    expect(eventos(amb)[0]).toMatchObject({ tipo_evento: "REIMPRESSAO", sucesso: true, tef_nsu: "12" });
  });

  it("carga de tabelas e desativação geram eventos", async () => {
    const amb = abrir({
      [`POST ${AGENTE}/pinpad/init`]: () => json({ success: true, terminalInfo: { model: "PPC930" } }),
      [`GET ${AGENTE}/pinpad/deactivation`]: () => new Response("null", { status: 200 }),
    });
    await screen.findByText("Pinpad PPC930 conectado");
    fireEvent.click(screen.getByRole("menuitem", { name: /Carga de Tabelas/ }));
    await screen.findByText("Tabelas carregadas! Pinpad PPC930 inicializado.");
    fireEvent.click(screen.getByRole("menuitem", { name: /Desativação/ }));
    await screen.findByText("Terminal TEF desativado com sucesso!");
    expect(eventos(amb)).toMatchObject([
      { tipo_evento: "CARGA_TABELAS", origem: "ADMINISTRATIVO", sucesso: true },
      { tipo_evento: "DESATIVACAO", origem: "ADMINISTRATIVO", sucesso: true },
    ]);
  });

  it("evento que não chega ao backend fica na fila local e é reenviado", async () => {
    let backendFora = true;
    const amb = abrir({
      [`POST ${AGENTE}/pinpad/init`]: () => json({ success: true }),
      [R_EVT]: () => (backendFora ? Promise.reject(new TypeError("rede")) : json({ success: true, statuscode: 200, msgerro: "", id_evento: "1" })),
      [`GET ${AGENTE}/pinpad/deactivation`]: () => new Response("null", { status: 200 }),
    });
    await screen.findByText("Pinpad PPC930 conectado");
    fireEvent.click(screen.getByRole("menuitem", { name: /Carga de Tabelas/ }));
    await waitFor(() => expect(localStorage.getItem("pdv_tef_eventos_pendentes")).toContain("CARGA_TABELAS"));
    backendFora = false;
    fireEvent.click(screen.getByRole("menuitem", { name: /Desativação/ }));
    await waitFor(() => expect(localStorage.getItem("pdv_tef_eventos_pendentes")).toBeNull());
    const enviados = amb.chamadasDe(R_EVT).map((c) => (c.body as { tipo_evento: string }).tipo_evento);
    expect(enviados.filter((t) => t === "CARGA_TABELAS").length).toBeGreaterThanOrEqual(3); // 2 tentativas + reenvio
    expect(enviados).toContain("DESATIVACAO");
  });

  it("menu por teclado: setas + Enter", async () => {
    abrir({ [`GET ${AGENTE}/charge/pending`]: () => json({ success: true, charges: [] }) });
    await screen.findByText("Pinpad PPC930 conectado");
    const dialogo = screen.getByRole("dialog");
    for (let i = 0; i < 4; i++) fireEvent.keyDown(dialogo, { key: "ArrowDown" });
    fireEvent.keyDown(dialogo, { key: "Enter" });
    await screen.findByText("Nenhuma transação pendente.");
    expect(screen.getByText("Transações Pendentes")).toBeInTheDocument();
    fireEvent.keyDown(dialogo, { key: "Escape" });
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });
});
