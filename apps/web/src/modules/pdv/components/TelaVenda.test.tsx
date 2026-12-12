import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { itemVenda, PRODUTOS, totais } from "@/test/fixtures-venda";
import { jsonResponse, renderComQuery, rotear } from "@/test/render";
import { VendaProvider } from "@/modules/venda/hooks/venda-context";
import { AcoesMenuProvider, useAcoesMenu } from "../hooks/acoes-menu";
import { TelaVenda } from "./TelaVenda";

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

// O checkout é do WEB-2: aqui só importa o contrato (onVoltar / onVendaConcluida).
vi.mock("@/modules/checkout/components/CheckoutScreen", () => ({
  CheckoutScreen: (p: { onVoltar: () => void; onVendaConcluida: () => void }) => (
    <div data-testid="checkout">
      <button onClick={p.onVoltar}>voltar-checkout</button>
      <button onClick={p.onVendaConcluida}>concluir-checkout</button>
    </div>
  ),
}));

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const SESSAO = { success: true, operador: { codigoOperador: 12, nomeOperador: "MARIA", codigoTerminal: 3, codigoLoja: 1 } };
const SEM_VENDA = { success: true, statuscode: 200, venda: { Success: false, StatusCode: 404, Header: { N_CodigoCupom: 0 }, Itens: [] }, totais: null };
const NOVA = { success: true, n_codigocupom: 12, n_controlecaixa: 346, d_data: "2026-12-10T10:00:00", cliente: { codigo: "9-9999", nome: "CONSUMIDOR" }, vendedor: { codigo: 12, nome: "MARIA" } };
const SEM_SENHA = { success: true, statuscode: 200, msgerro: "", data: { precisa_senha: false, mensagem: "", observacao_senha: "", codigo_nivel_acesso: 0, str_descr_nivel_acesso: "", operadores: [] } };
const PEDE_SUPERVISOR = {
  success: true,
  statuscode: 200,
  msgerro: "",
  data: { precisa_senha: true, mensagem: "", observacao_senha: "", codigo_nivel_acesso: 5, str_descr_nivel_acesso: "SUPERVISOR", ativaduplliberacao: "N", operadores: [{ n_codigooperador: 2, str_nome: "ANA", str_desativar_dupla_liberacao: "N" }] },
};
const corpo = (init?: RequestInit) => JSON.parse(String(init?.body));
type Rotas = Parameters<typeof rotear>[0];

function vendaAbertaCom(itens: ReturnType<typeof itemVenda>[], t = totais(0)) {
  return {
    success: true,
    statuscode: 200,
    venda: {
      Success: true,
      StatusCode: 200,
      Header: { N_CodigoCupom: 12, N_ControleCaixa: 346, D_Data: "2026-12-10T10:00:00", N_CodigoOperador: 12, N_CodigoVendedor: 12, NomeVendedor: "MARIA", STR_CodigoCliente: "9-9999", STR_Cliente: "CONSUMIDOR" },
      Itens: itens.map(({ n_controlecaixa: _a, n_codigocupom: _b, ...i }) => ({ ...i, str_estornado: "N" as const })),
    },
    totais: t,
  };
}

/** Rotas comuns + as do teste. Guarda cada chamada (rota → corpo). */
function montarApi(extra: Rotas, aberta: unknown = SEM_VENDA) {
  const chamadas: Array<[string, unknown]> = [];
  const base: Rotas = {
    "GET /api/session": () => jsonResponse(SESSAO),
    "GET /api/pdv/produtos/pdv": () => jsonResponse(PRODUTOS),
    "GET /api/pdv/comandas/pdv": () => jsonResponse([{ id: "1", numeroComanda: "10", numeroMesa: "4", nomeCliente: "JOAO", tempoAberto: 65, valorTotal: 88.8 }]),
    "POST /api/pdv/venda/aberta": () => jsonResponse(aberta),
    "GET /api/pdv/venda/formapagto?n_controlecaixa=346&n_codigocupom=12": () => jsonResponse({ success: true, statuscode: 200, msgerro: "", data: [] }),
  };
  const rotas = { ...base, ...extra };
  const espiadas = Object.fromEntries(
    Object.entries(rotas).map(([k, h]) => [
      k,
      (init?: RequestInit) => {
        chamadas.push([k, init?.body ? corpo(init) : undefined]);
        return h(init);
      },
    ]),
  );
  fetchMock.mockImplementation(rotear(espiadas));
  return { chamadas, de: (rota: string) => chamadas.filter(([k]) => k === rota).map(([, c]) => c) };
}

let menu: ReturnType<typeof useAcoesMenu>;
function EspiaMenu() {
  menu = useAcoesMenu();
  return null;
}

function renderTela() {
  return renderComQuery(
    <AcoesMenuProvider>
      <VendaProvider>
        <EspiaMenu />
        <TelaVenda nControleCaixa={346} />
      </VendaProvider>
    </AcoesMenuProvider>,
  );
}

describe("TelaVenda", () => {
  it("adicionar item abre a venda automaticamente, soma no item ativo e bloqueia o logout", async () => {
    let qtdNoServidor = 0;
    const api = montarApi({
      "POST /api/pdv/venda/nova": () => jsonResponse(NOVA, 201),
      "POST /api/pdv/venda/item/add": (i) => {
        qtdNoServidor = corpo(i).quantidade;
        return jsonResponse({ success: true, statusCode: 200, msgErro: "", item: itemVenda(1, 1, "Café expresso", qtdNoServidor, 5.5), totais: totais(5.5 * qtdNoServidor) });
      },
      "PUT /api/pdv/venda/item": (i) => {
        qtdNoServidor = corpo(i).quantidade;
        return jsonResponse({ success: true, statusCode: 200, msgErro: "", item: itemVenda(1, 1, "Café expresso", qtdNoServidor, 5.5), totais: totais(5.5 * qtdNoServidor) });
      },
    });
    renderTela();
    const busca = await screen.findByLabelText("Buscar produto");
    await screen.findByRole("button", { name: "Adicionar Café expresso" });
    await waitFor(() => expect(menu.acoes["nova-venda"]?.habilitada).toBe(true));

    // Calculadora: 3*1 = quantidade 3; depois o código do produto + Enter adiciona.
    fireEvent.change(busca, { target: { value: "3*1" } });
    fireEvent.keyDown(busca, { key: "Enter" });
    expect(screen.getByLabelText("Quantidade")).toHaveValue("3");
    fireEvent.change(busca, { target: { value: "7891000100103" } });
    fireEvent.keyDown(busca, { key: "Enter" });

    expect(await screen.findByTestId("item-1")).toHaveTextContent("Café expresso");
    expect(api.de("POST /api/pdv/venda/nova")).toEqual([{ n_controlecaixa: 346, n_codigooperador: 12 }]);
    expect(api.de("POST /api/pdv/venda/item/add")).toEqual([{ n_controlecaixa: 346, n_codigocupom: 12, n_codigoproduto: 1, quantidade: 3 }]);
    await waitFor(() => expect(screen.getByTestId("total")).toHaveTextContent("R$ 16,50"));
    expect(screen.getByLabelText("Quantidade")).toHaveValue("1");
    expect(menu.bloquearSaida).toBe(true);
    expect(menu.acoes["cancelar-venda"]?.habilitada).toBe(true);

    // Clique no mesmo produto: PUT com a quantidade total (3 + 1).
    fireEvent.click(screen.getByRole("button", { name: "Adicionar Café expresso" }));
    await waitFor(() => expect(api.de("PUT /api/pdv/venda/item")).toEqual([{ n_controlecaixa: 346, n_codigocupom: 12, n_itemproduto: 1, n_codigoproduto: 1, quantidade: 4, preco: 0, estorno: "N" }]));
    await waitFor(() => expect(screen.getByTestId("total")).toHaveTextContent("R$ 22,00"));
    expect(api.de("POST /api/pdv/venda/nova")).toHaveLength(1);
  });

  it("produto a peso lê a balança", async () => {
    const api = montarApi(
      {
        "GET /api/pdv/balanca/peso": () => jsonResponse({ success: true, peso: 0.512, unidade: "kg" }),
        "POST /api/pdv/venda/item/add": (i) =>
          jsonResponse({ success: true, statusCode: 200, msgErro: "", item: itemVenda(2, 30, "Queijo minas", corpo(i).quantidade, 49.9), totais: totais(25.55) }),
      },
      vendaAbertaCom([]),
    );
    renderTela();
    fireEvent.click(await screen.findByRole("button", { name: "Adicionar Queijo minas" }));
    expect(await screen.findByTestId("item-2")).toHaveTextContent("0,512 KG");
    expect(api.de("POST /api/pdv/venda/item/add")[0]).toMatchObject({ n_codigoproduto: 30, quantidade: 0.512 });
  });

  it("recupera a venda aberta e estorna o item com liberação quando a API pede (op. 31)", async () => {
    let tentativa = 0;
    const api = montarApi(
      {
        "PUT /api/pdv/venda/item": () =>
          ++tentativa === 1
            ? jsonResponse({ success: false, statusCode: 403, msgErro: "Estorno de item exige liberação" }, 403)
            : jsonResponse({ success: true, statusCode: 200, msgErro: "", totais: totais(4.5) }),
        "POST /api/pdv/operador/ultimoacesso": () => jsonResponse(SEM_SENHA),
        "POST /api/pdv/operador/pedirsenha": () => jsonResponse(PEDE_SUPERVISOR),
        "POST /api/pdv/operador/validarsenha": () => jsonResponse({ success: true, statuscode: 200, msgerro: "", data: { autorizado: true, mensagem: "ok", id_liberacao: "91" } }),
      },
      vendaAbertaCom([itemVenda(1, 1, "Café expresso", 2, 5.5), itemVenda(2, 2, "Pão de queijo", 1, 4.5)], totais(15.5, 15.5, {}, 2)),
    );
    renderTela();
    expect(await screen.findByTestId("item-2")).toBeInTheDocument();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Venda #12 com 2 itens recuperada"));

    fireEvent.click(screen.getByRole("button", { name: "Estornar Café expresso" }));
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByText("Estorno de item exige liberação")).toBeInTheDocument();
    fireEvent.click(await within(dialogo).findByRole("button", { name: /^2 ANA/ }));
    fireEvent.change(within(dialogo).getByPlaceholderText("Digite a senha"), { target: { value: "4321" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: /^Confirma/ }));

    await waitFor(() => expect(screen.getByTestId("item-1")).toHaveTextContent("ESTORNADO"));
    const puts = api.de("PUT /api/pdv/venda/item");
    expect(puts).toHaveLength(2);
    expect(puts[0]).toEqual({ n_controlecaixa: 346, n_codigocupom: 12, n_itemproduto: 1, n_codigoproduto: 1, quantidade: 0, preco: 0, estorno: "S" });
    expect(puts[1]).toMatchObject({ estorno: "S", id_liberacao: 91 });
    expect(api.de("POST /api/pdv/operador/validarsenha")[0]).toMatchObject({ codigo_operacao: 31, n_controlecaixa: 346, n_codigocupom: 12 });
    expect(screen.getByTestId("total")).toHaveTextContent("R$ 4,50");
  });

  it("botão '-' (reduzir quantidade) pede liberação op. 31 quando a API exige e reenvia com id_liberacao", async () => {
    let tentativa = 0;
    const api = montarApi(
      {
        "PUT /api/pdv/venda/item": (i) =>
          ++tentativa === 1
            ? jsonResponse({ success: false, statusCode: 403, msgErro: "ESTORNO DE ITEM exige liberação" }, 403)
            : jsonResponse({ success: true, statusCode: 200, msgErro: "", item: itemVenda(1, 1, "Café expresso", corpo(i).quantidade, 5.5), totais: totais(5.5) }),
        "POST /api/pdv/operador/ultimoacesso": () => jsonResponse(SEM_SENHA),
        "POST /api/pdv/operador/pedirsenha": () => jsonResponse(PEDE_SUPERVISOR),
        "POST /api/pdv/operador/validarsenha": () => jsonResponse({ success: true, statuscode: 200, msgerro: "", data: { autorizado: true, mensagem: "ok", id_liberacao: "92" } }),
      },
      vendaAbertaCom([itemVenda(1, 1, "Café expresso", 2, 5.5)], totais(11, 11, {}, 1)),
    );
    renderTela();
    expect(await screen.findByTestId("item-1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Diminuir Café expresso" }));
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByText("ESTORNO DE ITEM exige liberação")).toBeInTheDocument();
    fireEvent.click(await within(dialogo).findByRole("button", { name: /^2 ANA/ }));
    fireEvent.change(within(dialogo).getByPlaceholderText("Digite a senha"), { target: { value: "4321" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: /^Confirma/ }));

    await waitFor(() => expect(screen.getByTestId("total")).toHaveTextContent("R$ 5,50"));
    const puts = api.de("PUT /api/pdv/venda/item");
    expect(puts).toHaveLength(2);
    expect(puts[0]).toEqual({ n_controlecaixa: 346, n_codigocupom: 12, n_itemproduto: 1, n_codigoproduto: 1, quantidade: 1, preco: 0, estorno: "N" });
    expect(puts[1]).toMatchObject({ quantidade: 1, estorno: "N", id_liberacao: 92 });
    expect(api.de("POST /api/pdv/operador/validarsenha")[0]).toMatchObject({ codigo_operacao: 31, n_controlecaixa: 346, n_codigocupom: 12 });
  });

  it("F7 aplica desconto de 10% pelo teclado e mostra os totais recalculados", async () => {
    const api = montarApi(
      {
        "PUT /api/pdv/venda/desconto": () =>
          jsonResponse({
            success: true,
            statuscode: 200,
            totais_recalculados: totais(20, 18, { desc_acre_porc_prod: -10, desc_acre_dinh_prod: -2, str_tipo_desconto: "%" }),
            itens: [{ ...itemVenda(1, 1, "Café expresso", 2, 10), valores: { ...itemVenda(1, 1, "", 2, 10).valores, desconto: 2, total_item_liquido: 18 }, success: true }],
          }),
      },
      vendaAbertaCom([itemVenda(1, 1, "Café expresso", 2, 10)], totais(20)),
    );
    renderTela();
    await screen.findByTestId("item-1");
    fireEvent.keyDown(window, { key: "F7" });
    const dialogo = await screen.findByRole("dialog");
    for (const key of ["1", "0", "0"]) fireEvent.keyDown(dialogo, { key });
    expect(within(dialogo).getByTestId("visor-desconto")).toHaveTextContent("10,0%");
    expect(within(dialogo).getByTestId("novo-total")).toHaveTextContent("R$ 18,00");
    fireEvent.keyDown(dialogo, { key: "Enter" });

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(api.de("PUT /api/pdv/venda/desconto")).toEqual([
      { n_controlecaixa: 346, n_codigocupom: 12, tipo_operacao: "DESCONTO", tipo_desconto: "%", n_desc_acre_porc_geral: 10, n_desc_acre_dinh_geral: 0 },
    ]);
    expect(screen.getByTestId("ajuste")).toHaveTextContent("-R$ 2,00");
    expect(screen.getByTestId("total")).toHaveTextContent("R$ 18,00");
    expect(screen.getByTestId("item-1")).toHaveTextContent("Desc: R$ 2,00");
  });

  it("cancelar venda pelo menu: motivo, liberação op. 30 e /venda/estornar com quem liberou", async () => {
    const api = montarApi(
      {
        "POST /api/pdv/operador/ultimoacesso": () => jsonResponse(SEM_SENHA),
        "POST /api/pdv/operador/pedirsenha": () => jsonResponse(PEDE_SUPERVISOR),
        "POST /api/pdv/operador/validarsenha": () => jsonResponse({ success: true, statuscode: 200, msgerro: "", data: { autorizado: true, mensagem: "ok", id_liberacao: "5" } }),
        "POST /api/pdv/venda/estornar": (i) => jsonResponse({ success: true, statusCode: 200, msgErro: "", ...corpo(i), operacao: "CANCELAMENTO" }),
      },
      vendaAbertaCom([itemVenda(1, 1, "Café expresso", 2, 5.5)], totais(11)),
    );
    renderTela();
    await screen.findByTestId("item-1");
    await waitFor(() => expect(menu.acoes["cancelar-venda"]?.habilitada).toBe(true));
    act(() => menu.acoes["cancelar-venda"]?.executar());

    expect(await screen.findByTestId("total-cancelar")).toHaveTextContent("R$ 11,00");
    const confirmar = screen.getByRole("button", { name: /Confirmar cancelamento/ });
    fireEvent.change(screen.getByPlaceholderText(/motivo do cancelamento/), { target: { value: "curto" } });
    expect(screen.getByText(/no mínimo 15 caracteres/)).toBeInTheDocument();
    expect(confirmar).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText(/motivo do cancelamento/), { target: { value: "Cliente desistiu da compra" } });
    fireEvent.click(confirmar);

    fireEvent.click(await screen.findByRole("button", { name: /^2 ANA/ }));
    fireEvent.change(screen.getByPlaceholderText("Digite a senha"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: /^Confirma$/ }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Venda cancelada com sucesso!"));
    expect(api.de("POST /api/pdv/venda/estornar")).toEqual([
      { n_controlecaixa: 346, n_codigocupom: 12, n_codigooperador: 12, n_codigooperador_liberacao: 2, motivo_cancelamento: "Cliente desistiu da compra", id_liberacao: 5 },
    ]);
    expect(api.de("POST /api/pdv/operador/validarsenha")[0]).toMatchObject({ codigo_operacao: 30 });
    await waitFor(() => expect(screen.queryByTestId("item-1")).not.toBeInTheDocument());
    expect(menu.bloquearSaida).toBe(false);
  });

  it("F9 busca cliente e troca o cliente da venda", async () => {
    const api = montarApi(
      {
        "POST /api/pdv/cliente/consultar": () =>
          jsonResponse({
            success: true,
            statusCode: 200,
            data: { total: 1, clientes: [{ codigo_cliente: "1-0001", fantasia_conjunta: "", razao_nome: "JOAO SILVA", cnpj_cpf: "12345678901", ie_rg: "", endereco: "", end_numero: "", bairro: "", cidade: "", estado: "", cep: "", fone1: "", fone2: "", fone3: "", status_cliente: "", ativo_inativo: "ATIVO" }] },
          }),
        "POST /api/pdv/venda/cliente/atualizar": (i) =>
          jsonResponse({ success: true, statusCode: 200, msgErro: "", data: { mensagem: "Cliente alterado", n_controlecaixa: 346, n_codigocupom: 12, codigo_cliente: corpo(i).codigo_cliente } }),
      },
      vendaAbertaCom([itemVenda(1, 1, "Café expresso", 1, 5.5)], totais(5.5)),
    );
    renderTela();
    expect(await screen.findByTestId("cliente-venda")).toHaveTextContent("9-9999 - CONSUMIDOR");
    await waitFor(() => expect(api.de("GET /api/pdv/venda/formapagto?n_controlecaixa=346&n_codigocupom=12")).toHaveLength(1));
    fireEvent.keyDown(window, { key: "F9" });
    const campo = await screen.findByPlaceholderText("Ex.: SILVA");
    fireEvent.change(campo, { target: { value: "joao" } });
    fireEvent.keyDown(campo, { key: "Enter" });
    fireEvent.click(await screen.findByRole("option"));

    await waitFor(() => expect(screen.getByTestId("cliente-venda")).toHaveTextContent("1-0001 - JOAO SILVA"));
    expect(api.de("POST /api/pdv/venda/cliente/atualizar")).toEqual([{ n_controlecaixa: 346, n_codigocupom: 12, codigo_cliente: "1-0001" }]);
    expect(toast.success).toHaveBeenCalledWith("Cliente alterado");
  });

  it("F9 com pagamento lançado avisa e não abre a busca", async () => {
    let consultou!: () => void;
    const consultado = new Promise<void>((r) => (consultou = r));
    montarApi(
      {
        "GET /api/pdv/venda/formapagto?n_controlecaixa=346&n_codigocupom=12": () => {
          consultou();
          return jsonResponse({ success: true, statuscode: 200, msgerro: "", data: [{}] });
        },
      },
      vendaAbertaCom([itemVenda(1, 1, "Café expresso", 1, 5.5)], totais(5.5)),
    );
    renderTela();
    await screen.findByTestId("item-1");
    await act(() => consultado);
    await act(() => new Promise((r) => setTimeout(r, 0)));
    fireEvent.click(screen.getByRole("button", { name: /Buscar cliente/ }));
    expect(toast.warning).toHaveBeenCalledWith(expect.stringMatching(/remova as formas de pagamento/), expect.anything());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("F3 abre o checkout e, concluída a venda, limpa a frente", async () => {
    montarApi({}, vendaAbertaCom([itemVenda(1, 1, "Café expresso", 1, 5.5)], totais(5.5)));
    renderTela();
    await screen.findByTestId("item-1");
    fireEvent.keyDown(window, { key: "F3" });
    expect(await screen.findByTestId("checkout")).toBeInTheDocument();
    fireEvent.click(screen.getByText("concluir-checkout"));
    expect(await screen.findByText("Carrinho vazio")).toBeInTheDocument();
    expect(menu.bloquearSaida).toBe(false);
  });

  it("sem produtos na API mostra o erro (sem os produtos de exemplo do legado)", async () => {
    montarApi({ "GET /api/pdv/produtos/pdv": () => jsonResponse({ success: false, error: "Falha no banco" }, 500) });
    renderTela();
    expect(await screen.findByText("Falha no banco")).toBeInTheDocument();
    expect(screen.queryByText("Café Expresso")).not.toBeInTheDocument();
  });
});
