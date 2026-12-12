import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { AGENTE, ambienteTef, json, renderTef, semEsperas } from "../test-utils";
import { CancelarTEFDialog, type TransacaoTEFCancelamento } from "./CancelarTEFDialog";

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

beforeEach(() => {
  vi.clearAllMocks();
  semEsperas();
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

const TRANSACAO: TransacaoTEFCancelamento = { valor: 30, nsu: "888", tef_vinculado: "S", autorizacao: "AUT9", bandeira: "ELO", parcelas: 3, descricaoDCP: "PARCELADO LOJA" };
const R_CANC = `GET ${AGENTE}/charge/cancelation/by-id/888`;
const R_GRAVAR = "POST /api/pdv/venda/tef/cancelar-transacao";
const GRAVAR_OK = { success: true, statuscode: 200, msgerro: "" };

function abrir(rotas: Parameters<typeof ambienteTef>[0] = {}) {
  const amb = ambienteTef({
    [R_CANC]: () => json({ status: "FINISHED", canceled: true, charge: { nsu: "888", isCanceled: true, authorizationCode: "AUT9", brand: "ELO", installmentNumber: 3 } }),
    [R_GRAVAR]: () => json(GRAVAR_OK),
    ...rotas,
  });
  vi.stubGlobal("fetch", vi.fn(amb.fetchImpl));
  const onCancelado = vi.fn();
  const onOpenChange = vi.fn();
  renderTef(<CancelarTEFDialog open onOpenChange={onOpenChange} transacao={TRANSACAO} n_controlecaixa={5} n_codigocupom={10} onCancelado={onCancelado} />);
  return { amb, onCancelado, onOpenChange };
}

describe("CancelarTEFDialog", () => {
  it("cancela no pinpad (NSU sem padding), grava no backend e avisa", async () => {
    const { amb, onCancelado } = abrir();
    await screen.findByText("Pinpad PPC930 conectado");
    expect(screen.getByTestId("dados-transacao")).toHaveTextContent("888");
    fireEvent.click(screen.getByRole("button", { name: /Confirmar cancelamento/ }));
    await waitFor(() => expect(onCancelado).toHaveBeenCalledTimes(1));
    expect(amb.chamadasDe(R_GRAVAR)[0]!.body).toMatchObject({
      N_ControleCaixa: 5,
      N_CodigoCupom: 10,
      CodigoLoja: 1,
      origem_venda: "PDV",
      valor: 30,
      tef_nsu: "888",
      tef_cod_autorizacao: "AUT9",
      tef_bandeira: "ELO",
      tef_tipo_transacao: "CREDITO_PARCELADO_LOJA_3X",
      tef_qtd_parcelas: 3,
      tef_payload: { canceled: true, status: "FINISHED", errors: [] },
    });
    expect(toast.success).toHaveBeenCalledWith("Cancelamento TEF realizado com sucesso!");
  });

  it("já cancelada (-1950) conta como sucesso; Enter confirma", async () => {
    const { onCancelado } = abrir({ [R_CANC]: () => json({ status: "FINISHED", canceled: false, errors: [{ code: -1950, description: "JÁ CANCELADA" }] }) });
    await screen.findByText("Pinpad PPC930 conectado");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Enter" });
    await waitFor(() => expect(onCancelado).toHaveBeenCalled());
    expect(toast.success).toHaveBeenCalledWith("Transação já cancelada anteriormente");
  });

  it("recusa no pinpad: não grava nem chama onCancelado", async () => {
    const { amb, onCancelado } = abrir({ [R_CANC]: () => json({ status: "ERROR", errors: [{ description: "Transação não encontrada" }] }) });
    await screen.findByText("Pinpad PPC930 conectado");
    fireEvent.click(screen.getByRole("button", { name: /Confirmar cancelamento/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Cancelamento não realizado: Transação não encontrada"));
    expect(amb.chamadasDe(R_GRAVAR)).toHaveLength(0);
    expect(onCancelado).not.toHaveBeenCalled();
  });

  it("backend não grava: estado 'cancelado sem registro'; prosseguir registra o evento de auditoria", async () => {
    const { amb, onCancelado, onOpenChange } = abrir({ [R_GRAVAR]: () => json({ success: false, statuscode: 500, msgerro: "Banco indisponível" }, 500) });
    await screen.findByText("Pinpad PPC930 conectado");
    fireEvent.click(screen.getByRole("button", { name: /Confirmar cancelamento/ }));
    const bloco = await screen.findByTestId("cancelado-sem-registro");
    expect(amb.chamadasDe(R_GRAVAR)).toHaveLength(3);
    expect(onCancelado).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onOpenChange).not.toHaveBeenCalledWith(false);

    fireEvent.click(within(bloco).getByRole("button", { name: /Prosseguir/ }));
    await waitFor(() => expect(onCancelado).toHaveBeenCalledTimes(1));
    expect(amb.chamadasDe(R_CANC)).toHaveLength(1);
    expect(amb.chamadasDe("POST /api/pdv/tef/eventos")[0]!.body).toMatchObject({ tipo_evento: "CANCELAMENTO", origem: "CHECKOUT", sucesso: true, tef_nsu: "888", valor: 30 });
  });
});
