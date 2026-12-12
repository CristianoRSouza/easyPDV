import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { renderComQuery } from "@/test/render";
import { CheckoutScreen } from "./CheckoutScreen";

// ---------------------------------------------------------------- mocks
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));
vi.mock("@/shared/http/api-client", () => ({ apiClient: api }));

const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const venda = vi.hoisted(() => ({
  vendaAberta: { n_controlecaixa: 10, n_codigocupom: 5, cliente: { codigo: "9-9999", nome: "CONSUMIDOR" } } as { n_controlecaixa: number; n_codigocupom: number; cliente: { codigo: string; nome: string } } | null,
  definirVenda: vi.fn(),
  recarregar: vi.fn(),
}));
vi.mock("@/modules/venda/hooks/venda-context", () => ({ useVenda: () => venda }));
vi.mock("@/modules/sessao/hooks/use-sessao", () => ({ useSessao: () => ({ data: { codigoOperador: 12, nomeOperador: "MARIA", codigoTerminal: 7, codigoLoja: 1 } }) }));
vi.mock("@/modules/loja/hooks/use-loja", () => ({ useLoja: () => ({ data: { codigoLoja: 1, razaoSocial: "LOJA", cnpj: "" } }) }));

/** Payload que cada stub devolve no "confirmar". */
const payload = vi.hoisted(() => ({ atual: {} as unknown }));
const stub = vi.hoisted(
  () =>
    (nome: string, callback: string) =>
    (props: Record<string, unknown>) => {
      if (!props.open) return null;
      const cb = props[callback] as (p: unknown) => void;
      return (
        <div data-testid={nome}>
          <button onClick={() => cb(payload.atual)}>stub-{nome}</button>
        </div>
      );
    },
);
const recebidas = vi.hoisted(() => ({ props: {} as Record<string, Record<string, unknown>> }));
const comProps = vi.hoisted(() => (nome: string, componente: (p: Record<string, unknown>) => unknown) => (p: Record<string, unknown>) => {
  recebidas.props[nome] = p;
  return componente(p);
});
vi.mock("@/modules/cartao-pos/components/CartaoPOSDialog", () => ({ CartaoPOSDialog: comProps("pos", stub("pos", "onConfirmar")) }));
vi.mock("@/modules/parcelamento/components/ParcelamentoDialog", () => ({ ParcelamentoDialog: comProps("parcelamento", stub("parcelamento", "onConfirmar")) }));
vi.mock("@/modules/delivery/components/DeliveryDialog", () => ({ DeliveryDialog: stub("delivery", "onConfirmar") }));
vi.mock("@/modules/cupom-especial/components/CupomEspecialDialog", () => ({ CupomEspecialDialog: stub("cupom", "onConfirmar") }));
vi.mock("@/modules/tef/components/CartaoTEFDialog", () => ({ CartaoTEFDialog: stub("tef", "onPagamentoRegistrado") }));
vi.mock("@/modules/tef/components/CancelarTEFDialog", () => ({ CancelarTEFDialog: comProps("cancelar-tef", stub("cancelar-tef", "onCancelado")) }));
vi.mock("@/modules/nfce/components/EmitirNFCeDialog", () => ({
  EmitirNFCeDialog: (p: { open: boolean; onEmitir: (d: unknown) => void; onConcluirSemNota: () => void }) =>
    p.open ? (
      <div data-testid="emitir">
        <button onClick={() => p.onEmitir({ tipo_impressao: "nenhuma", documento: "12345678909" })}>stub-emitir</button>
        <button onClick={p.onConcluirSemNota}>stub-sem-nota</button>
      </div>
    ) : null,
}));
vi.mock("@/modules/liberacao/components/SenhaLiberacaoDialog", () => ({
  SenhaLiberacaoDialog: comProps("senha", (p: Record<string, unknown>) =>
    p.open ? (
      <div data-testid="senha">
        <button onClick={() => (p.onLiberado as (r: unknown) => void)({ idLiberacao: 55, codigoOperadorLiberou: 5 })}>stub-senha</button>
      </div>
    ) : null,
  ),
}));
vi.mock("@/modules/nfce/components/ValidarNCMDialog", () => ({ ValidarNCMDialog: stub("ncm", "onProsseguir") }));
vi.mock("@/modules/nfce/components/NFCeSuccessDialog", () => ({ NFCeSuccessDialog: stub("sucesso", "onImprimir") }));
vi.mock("@/modules/nfce/components/NFCeJaEmitidaDialog", () => ({ NFCeJaEmitidaDialog: stub("ja-emitida", "onImprimir") }));

// ---------------------------------------------------------------- dados
const forma = (codigoFormaPagto: number, descricao: string, extra: Record<string, unknown> = {}) => ({
  codigoFormaPagto,
  descricao,
  permitir_troco: "N",
  ativa_cliente_venda: "N",
  favorito: "N",
  escondido: "N",
  ordem: 999,
  ...extra,
});
const FORMAS = [forma(1, "DINHEIRO", { permitir_troco: "S" }), forma(-1, "CARTÃO POS"), forma(-2, "CARTÃO TEF"), forma(104, "PIX"), forma(5, "PRAZO"), forma(7, "CUPOM ESPECIAL"), forma(103, "DELIVERY"), forma(8, "CREDIARIO", { ativa_cliente_venda: "S" })];

function lancado(o: { forma: number; desc: string; valor: number; item?: number; areceber?: string; nsu?: string; vinculado?: string; parcela?: string }) {
  const item = o.item ?? 1;
  return {
    base: { N_ControleCaixa: 10, N_CodigoCupom: 5, N_Cod_FormaPagto: o.forma, N_ItemFormaPagto: item, Valor: o.valor, STR_DescFormaPagto: o.desc, N_CodigoAReceber: o.areceber ?? `AR${item}` },
    parcelamento: { ItemParcela: item, StrParcela: o.parcela ?? "01/01", Prazo: 30, DataVencimento: "2027-01-09T00:00:00", NumeroDocumento: "D1", NumeroDocumentoDigito: "", NossoNumero: "" },
    banco: { CodContaBancaria: 0, CodigoBanco: "", Agencia: "", Conta: "", NomeBanco: "" },
    tef: { NSU: o.nsu ?? "", Autorizacao: "", DescricaoDCP: "", OperadoraCartao: "", Adquirente: "", TefVinculado: o.vinculado ?? "" },
  };
}

const vendaAberta = (cliente = { codigo: "9-9999", nome: "CONSUMIDOR" }, total = 100) => ({
  success: true,
  statuscode: 200,
  venda: { Success: true, StatusCode: 200, Header: { N_CodigoCupom: 5, N_ControleCaixa: 10, D_Data: "2026-12-10", N_CodigoOperador: 12, N_CodigoVendedor: 1, NomeVendedor: "V", STR_CodigoCliente: cliente.codigo, STR_Cliente: cliente.nome }, Itens: [] },
  totais: { success: true, n_controlecaixa: 10, n_codigocupom: 5, totais: { total_bruto: total, total_liquido: total, total_custo: 0, total_outros_receb: 0, qtd_itens: 1, qtd_mercadorias: 1 }, descontos: { desc_acre_porc_prod: 0, desc_acre_dinh_prod: 0, desc_acre_porc_serv: 0, desc_acre_dinh_serv: 0 } },
});

let pagamentos: ReturnType<typeof lancado>[] = [];
let respostaVenda = vendaAberta();
let posts: Record<string, unknown[]> = {};
let respostas: Record<string, unknown> = {};

beforeEach(() => {
  vi.clearAllMocks();
  pagamentos = [];
  respostaVenda = vendaAberta();
  posts = {};
  respostas = {};
  payload.atual = {};
  recebidas.props = {};
  venda.vendaAberta = { n_controlecaixa: 10, n_codigocupom: 5, cliente: { codigo: "9-9999", nome: "CONSUMIDOR" } };
  api.get.mockImplementation(async (caminho: string) => {
    if (caminho.startsWith("/venda/formapagto?")) return { success: true, statuscode: 200, msgerro: "", data: pagamentos };
    throw new Error(`GET inesperado: ${caminho}`);
  });
  api.post.mockImplementation(async (caminho: string, corpo: unknown) => {
    (posts[caminho] ??= []).push(corpo);
    if (caminho in respostas) return typeof respostas[caminho] === "function" ? (respostas[caminho] as (c: unknown) => unknown)(corpo) : respostas[caminho];
    switch (caminho) {
      case "/formapagto/pdv":
        return FORMAS;
      case "/venda/aberta":
        return respostaVenda;
      case "/venda/formapagto/prazo":
        return { success: true, statuscode: 200, msgerro: "", data: { prazo: 30, qtde_parcelas: 3, data_hoje: "2026-12-10" } };
      case "/venda/formapagto/add":
        return { success: true, statuscode: 200, msgerro: "", str_descformapagto: "OK", valor: 1 };
      case "/venda/formapagto/delete":
      case "/venda/formapagto/edit":
        return { success: true, statuscode: 200, msgerro: "" };
      default:
        throw new Error(`POST inesperado: ${caminho}`);
    }
  });
});

const corpo = (rota: string, i = 0) => posts[rota]?.[i] as Record<string, Record<string, unknown>>;
const renderizar = (extra: Partial<Parameters<typeof CheckoutScreen>[0]> = {}) => {
  const props = { onVoltar: vi.fn(), onVendaConcluida: vi.fn(), onBuscarCliente: vi.fn(), ...extra };
  renderComQuery(<CheckoutScreen {...props} />);
  return props;
};
const carregado = () => screen.findByTestId("total-venda");

// ---------------------------------------------------------------- testes
describe("CheckoutScreen", () => {
  it("dinheiro com troco: F1, digita R$ 150,00, Enter grava e mostra o troco", async () => {
    renderizar();
    expect(await carregado()).toHaveTextContent("R$ 100,00");
    await screen.findByRole("button", { name: /^Dinheiro \(1\)/ });

    fireEvent.keyDown(window, { key: "F1" });
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByTestId("visor-valor")).toHaveTextContent("100,00");
    for (const key of ["1", "5", "0", "0", "0"]) fireEvent.keyDown(dialogo, { key });
    expect(within(dialogo).getByTestId("visor-valor")).toHaveTextContent("150,00");
    expect(within(dialogo).getByTestId("valor-troco")).toHaveTextContent("50,00");

    pagamentos = [lancado({ forma: 1, desc: "DINHEIRO", valor: 150 })];
    fireEvent.keyDown(dialogo, { key: "Enter" });
    await waitFor(() => expect(screen.getByTestId("troco")).toHaveTextContent("R$ 50,00"));
    const c = corpo("/venda/formapagto/add");
    expect(c.base).toEqual({ N_ControleCaixa: 10, N_CodigoCupom: 5, N_Cod_FormaPagto: 1, Valor: 150 });
    expect(c.parcelamento).toMatchObject({ FoiInformado: false, Parcelas: 1, PrazoDias: 0 });
    expect(String(c.parcelamento?.DataVencimento)).toMatch(/^\d{4}-\d{2}-\d{2}T00:00:00$/);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Confirmar venda/ })).toBeEnabled();
  });

  it("botão R no dinheiro lança o restante direto", async () => {
    renderizar();
    await carregado();
    fireEvent.click(await screen.findByRole("button", { name: /Pagar restante .* Dinheiro/ }));
    await waitFor(() => expect(corpo("/venda/formapagto/add")?.base).toMatchObject({ N_Cod_FormaPagto: 1, Valor: 100 }));
  });

  it("prazo 3x com entrada: consulta o prazo, abre o parcelamento e grava os blocos + liberação", async () => {
    renderizar();
    await carregado();
    fireEvent.click(await screen.findByRole("button", { name: /^Prazo \(5\)/ }));
    await screen.findByTestId("parcelamento");
    expect(corpo("/venda/formapagto/prazo")).toMatchObject({ n_cod_forma_pagto: 5, str_codigocliente: "9-9999" });
    expect(recebidas.props.parcelamento).toMatchObject({ dadosPrazo: { prazo: 30, qtde_parcelas: 3 }, restanteCentavos: 10000, nControleCaixa: 10, nCodigoCupom: 5, cliente: { codigo: "9-9999", nome: "CONSUMIDOR" } });

    const parcelamento = { FoiInformado: true, AtivarEntrada: true, PrazoDiasEntrada: 0, DataEntradaISO: "2026-12-10T00:00:00", Parcelas: 3, PrazoDias: 30, DataVencimento: "2027-01-09T00:00:00", ManterMesmoDiaMes: false };
    payload.atual = { valor: 100, parcelamento, idLiberacao: "42" };
    fireEvent.click(screen.getByText("stub-parcelamento"));
    await waitFor(() => expect(corpo("/venda/formapagto/add")).toBeDefined());
    const c = corpo("/venda/formapagto/add");
    expect(c.base).toMatchObject({ N_Cod_FormaPagto: 5, Valor: 100 });
    expect(c.parcelamento).toEqual(parcelamento);
    expect(c.id_liberacao).toBe("42");
    await waitFor(() => expect(screen.queryByTestId("parcelamento")).not.toBeInTheDocument());
  });

  it("F2 abre o Cartão POS (bug do legado) e grava o bloco tef completo", async () => {
    renderizar();
    await carregado();
    await screen.findByRole("button", { name: /^Cartão Pos \(601\)/ });
    fireEvent.keyDown(window, { key: "F2" });
    await screen.findByTestId("pos");
    const tef = { FoiInformado: true, TefPos: "1", Autorizacao: "A9", NSU: "777", IDAdquirente: "AD1", CodigoDCP: 3, CodigoOpCartao: 2, Adquirente: "REDE", Bandeira: "VISA", CvDocNsu: "777", OpcaoPagamento: "3" };
    payload.atual = { valor: 100, parcelas: 3, tef, descricao: "Crédito - VISA" };
    fireEvent.click(screen.getByText("stub-pos"));
    await waitFor(() => expect(corpo("/venda/formapagto/add")).toBeDefined());
    const c = corpo("/venda/formapagto/add");
    expect(c.base).toMatchObject({ N_Cod_FormaPagto: 601, Valor: 100 });
    expect(c.tef).toEqual(tef);
    expect(c.parcelamento).toMatchObject({ Parcelas: 3, PrazoDias: 0 });
  });

  it("F3 abre o TEF e recarrega a lista quando o TEF grava o pagamento", async () => {
    renderizar();
    await carregado();
    await screen.findByRole("button", { name: /^Cartão Tef \(602\)/ });
    fireEvent.keyDown(window, { key: "F3" });
    await screen.findByTestId("tef");
    const antes = api.get.mock.calls.length;
    fireEvent.click(screen.getByText("stub-tef"));
    await waitFor(() => expect(api.get.mock.calls.length).toBeGreaterThan(antes));
    expect(screen.queryByTestId("tef")).not.toBeInTheDocument();
  });

  it("cupom especial: envia a forma fiscal, código e descrição", async () => {
    renderizar();
    await carregado();
    fireEvent.click(await screen.findByRole("button", { name: /^Cupom Especial \(7\)/ }));
    await screen.findByTestId("cupom");
    payload.atual = { valor: 40, formaFiscal: { codigo: "03", descricao: "CARTÃO DE CRÉDITO" } };
    fireEvent.click(screen.getByText("stub-cupom"));
    await waitFor(() => expect(corpo("/venda/formapagto/add")).toBeDefined());
    expect(corpo("/venda/formapagto/add").base).toEqual({ N_ControleCaixa: 10, N_CodigoCupom: 5, N_Cod_FormaPagto: 7, Valor: 40, FormaPagtoCupomEspecial: 3, CupomEspecialCodigo: "03", CupomEspecialDescricao: "CARTÃO DE CRÉDITO" });
  });

  it("delivery: grava o bloco, relê a venda e atualiza o cliente do contexto", async () => {
    renderizar();
    await carregado();
    fireEvent.click(await screen.findByRole("button", { name: /^Delivery \(103\)/ }));
    await screen.findByTestId("delivery");
    const delivery = { FoiInformado: true, StatusCliente: "INSERT", Telefone: "11999998888", NomeCliente: "JOÃO", TaxaEntrega: 5, CodigoLoja: 1 };
    payload.atual = { valor: 100, delivery };
    respostaVenda = vendaAberta({ codigo: "1-0002", nome: "JOÃO" }, 105);
    fireEvent.click(screen.getByText("stub-delivery"));
    await waitFor(() => expect(venda.definirVenda).toHaveBeenCalledWith(expect.objectContaining({ cliente: expect.objectContaining({ codigo: "1-0002", nome: "JOÃO" }) })));
    expect(corpo("/venda/formapagto/add").delivery).toEqual(delivery);
    await waitFor(() => expect(screen.getByTestId("total-venda")).toHaveTextContent("R$ 105,00"));
    expect(screen.getByTestId("cliente-checkout")).toHaveTextContent("JOÃO");
  });

  it("forma que exige cliente com consumidor final: avisa e abre a busca de cliente", async () => {
    const props = renderizar();
    await carregado();
    fireEvent.click(await screen.findByRole("button", { name: /^Crediario \(8\)/ }));
    expect(toast.error).toHaveBeenCalledWith("Cliente obrigatório", expect.anything());
    await waitFor(() => expect(props.onBuscarCliente).toHaveBeenCalled(), { timeout: 2000 });
    expect(posts["/venda/formapagto/prazo"]).toBeUndefined();
  });

  it("editar pagamento: muda o documento e manda a data com fuso de Brasília", async () => {
    pagamentos = [lancado({ forma: 5, desc: "PRAZO", valor: 60 })];
    renderizar();
    await carregado();
    fireEvent.click(await screen.findByRole("button", { name: "Editar PRAZO" }));
    const dialogo = await screen.findByRole("dialog");
    fireEvent.change(within(dialogo).getByLabelText("Número do documento"), { target: { value: "NF-99" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: /Salvar alterações/ }));
    await waitFor(() => expect(corpo("/venda/formapagto/edit")).toBeDefined());
    expect(corpo("/venda/formapagto/edit")).toEqual({ N_ControleCaixa: 10, N_CodigoCupom: 5, N_ItemFormaPagto: 1, N_CodigoAReceber: "AR1", Valor: 60, DataVencimento: "2027-01-09T00:00:00-03:00", NumeroDocumento: "NF-99", CodContaBancaria: null });
  });

  it("excluir pagamento comum chama o delete; cartão com TEF vinculado passa pelo cancelamento", async () => {
    pagamentos = [lancado({ forma: 5, desc: "PRAZO", valor: 30, item: 1 }), lancado({ forma: 602, desc: "CARTÃO TEF", valor: 70, item: 2, nsu: "123456", vinculado: "S", parcela: "01/01" })];
    renderizar();
    await carregado();
    fireEvent.click(await screen.findByRole("button", { name: "Excluir PRAZO" }));
    await waitFor(() => expect(corpo("/venda/formapagto/delete")).toEqual({ n_controlecaixa: 10, n_codigocupom: 5, n_cod_formapagto: 5, n_itemformapagto: 1, n_codigoareceber: "AR1" }));

    fireEvent.click(screen.getByRole("button", { name: "Excluir CARTÃO TEF" }));
    await screen.findByTestId("cancelar-tef");
    expect(posts["/venda/formapagto/delete"]).toHaveLength(1);
    expect(recebidas.props["cancelar-tef"]).toMatchObject({ transacao: { nsu: "123456", tef_vinculado: "S", valor: 70, valorTotal: 70, parcelas: 1 }, n_controlecaixa: 10, n_codigocupom: 5 });
    // O cancelar-transacao já tira o pagamento da venda na API: o checkout só recarrega, sem delete.
    const getsAntes = api.get.mock.calls.length;
    fireEvent.click(screen.getByText("stub-cancelar-tef"));
    await waitFor(() => expect(api.get.mock.calls.length).toBeGreaterThan(getsAntes));
    expect(posts["/venda/formapagto/delete"]).toHaveLength(1);
    expect(toast.success).toHaveBeenCalledWith("Pagamento removido", expect.anything());
  });

  it("editar fiado acima do limite: a API pede liberação (403), pede a senha e reenvia com id_liberacao", async () => {
    pagamentos = [lancado({ forma: 5, desc: "PRAZO", valor: 60 })];
    respostas["/venda/formapagto/edit"] = (c: unknown) =>
      (c as { id_liberacao?: number }).id_liberacao
        ? { success: true, statuscode: 200, msgerro: "" }
        : { success: false, statusCode: 403, statuscode: 403, msgErro: "Operação exige liberação por senha.", msgerro: "Operação exige liberação por senha.", erro: "" };
    renderizar();
    await carregado();
    fireEvent.click(await screen.findByRole("button", { name: "Editar PRAZO" }));
    const dialogo = await screen.findByRole("dialog");
    fireEvent.click(within(dialogo).getByRole("button", { name: /Salvar alterações/ }));
    await screen.findByTestId("senha");
    expect(recebidas.props.senha).toMatchObject({ codigoOperacao: 26, n_controlecaixa: 10, n_codigocupom: 5 });
    fireEvent.click(screen.getByText("stub-senha"));
    await waitFor(() => expect(posts["/venda/formapagto/edit"]).toHaveLength(2));
    expect(corpo("/venda/formapagto/edit", 0)).not.toHaveProperty("id_liberacao");
    expect(corpo("/venda/formapagto/edit", 1)).toMatchObject({ id_liberacao: 55, Valor: 60 });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Pagamento atualizado", expect.anything()));
  });

  it("confirmar venda: finaliza, verifica, emite a NFC-e sem impressão, imprime e conclui", async () => {
    pagamentos = [lancado({ forma: 1, desc: "DINHEIRO", valor: 100 })];
    respostas["/venda/finalizar"] = { success: true, statuscode: 200, msgerro: "", n_controlecaixa: 10, n_codigocupom: 5, status: "closed" };
    respostas["/nfce/verificar"] = { success: true, statusCode: 200, msgErro: "", data: { ja_emitida: false, n_controlecaixa: 10, n_codigocupom: 5, alerta_certificado: "Vence em 10 dias" } };
    respostas["/nfce/validar-ncm"] = { success: true, statusCode: 200, msgErro: "", data: { tem_pendencias: false, itens: [] } };
    respostas["/nfce/emitir"] = { success: true, data: { n_controlecaixa: 10, n_codigocupom: 5, msg: "NFC-e emitida com sucesso.", tipo_impressao: "nenhuma" } };
    respostas["/nfce/imprimir"] = { success: true, data: { n_controlecaixa: 10, n_codigocupom: 5, msg: "Impresso" } };
    const props = renderizar();
    await carregado();
    await waitFor(() => expect(screen.getByRole("button", { name: /Confirmar venda/ })).toBeEnabled());

    fireEvent.keyDown(document.body, { key: "Enter" });
    await screen.findByTestId("emitir");
    expect(corpo("/venda/finalizar")).toEqual({ n_controlecaixa: 10, n_codigocupom: 5 });
    expect(corpo("/nfce/verificar")).toEqual({ n_controlecaixa: 10, n_codigocupom: 5, codigo_loja: 1, codigo_terminal: 7 });

    fireEvent.click(screen.getByText("stub-emitir"));
    await screen.findByTestId("sucesso");
    expect(corpo("/nfce/emitir")).toEqual({ tipo_impressao: "nenhuma", documento: "12345678909", n_controlecaixa: 10, n_codigocupom: 5, cod_terminal: 7, codigo_loja: 1, fp_cupom_especial: 0 });
    expect(props.onVendaConcluida).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("stub-sucesso"));
    await waitFor(() => expect(props.onVendaConcluida).toHaveBeenCalledTimes(1));
    expect(corpo("/nfce/imprimir")).toMatchObject({ tipo_impressao: "completa", codigo_terminal: 7 });
  });

  it("NCM pendente: abre a validação, prossegue para a emissão; concluir sem nota encerra a venda", async () => {
    pagamentos = [lancado({ forma: 1, desc: "DINHEIRO", valor: 100 })];
    respostas["/venda/finalizar"] = { success: true, statuscode: 200, msgerro: "", n_controlecaixa: 10, n_codigocupom: 5, status: "closed" };
    respostas["/nfce/verificar"] = { success: true, statusCode: 200, msgErro: "", data: { ja_emitida: false, n_controlecaixa: 10, n_codigocupom: 5 } };
    respostas["/nfce/validar-ncm"] = { success: true, statusCode: 200, msgErro: "", data: { tem_pendencias: true, total_itens_pendentes: 1, itens: [{ n_codigoproduto: 3 }] } };
    const props = renderizar();
    await carregado();
    fireEvent.click(await screen.findByRole("button", { name: /Confirmar venda/ }));
    await screen.findByTestId("ncm");
    fireEvent.click(screen.getByText("stub-ncm"));
    await screen.findByTestId("emitir");
    fireEvent.click(screen.getByText("stub-sem-nota"));
    expect(props.onVendaConcluida).toHaveBeenCalledTimes(1);
    expect(posts["/nfce/emitir"]).toBeUndefined();
  });

  it("finalizar recusado pela API mantém a tela e mostra o motivo; certificado vencido não conclui", async () => {
    pagamentos = [lancado({ forma: 1, desc: "DINHEIRO", valor: 100 })];
    respostas["/venda/finalizar"] = { success: false, statuscode: 409, msgerro: "Pagamentos insuficientes" };
    const props = renderizar();
    await carregado();
    fireEvent.click(await screen.findByRole("button", { name: /Confirmar venda/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Não foi possível finalizar a venda", { description: "Pagamentos insuficientes" }));
    expect(posts["/nfce/verificar"]).toBeUndefined();

    respostas["/venda/finalizar"] = { success: true, statuscode: 200, msgerro: "", n_controlecaixa: 10, n_codigocupom: 5, status: "closed" };
    respostas["/nfce/verificar"] = { success: false, statusCode: 403, msgErro: "Certificado vencido" };
    fireEvent.click(screen.getByRole("button", { name: /Confirmar venda/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Certificado Digital Vencido", expect.objectContaining({ description: "Certificado vencido" })));
    expect(props.onVendaConcluida).not.toHaveBeenCalled();
    // Já finalizada: oferece concluir sem nota e não volta para a venda.
    fireEvent.click(screen.getByRole("button", { name: /Concluir sem NFC-e/ }));
    expect(props.onVendaConcluida).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: /Voltar/ })).toBeDisabled();
  });

  it("Esc volta para a venda; sem venda aberta mostra o aviso", async () => {
    const props = renderizar();
    await carregado();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(props.onVoltar).toHaveBeenCalled();
  });
});

describe("CheckoutScreen sem venda", () => {
  it("mostra o aviso", () => {
    venda.vendaAberta = null;
    renderizar();
    expect(screen.getByText("Nenhuma venda aberta")).toBeInTheDocument();
  });
});
