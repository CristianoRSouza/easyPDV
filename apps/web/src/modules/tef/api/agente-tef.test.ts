import {
  CONFIG_AGENTE_TEF,
  autorizarPagamento,
  buscarTransacaoPorNsu,
  cancelarTransacao,
  confirmarTransacao,
  consultarStatus,
  desativarPinpad,
  desfazerTransacao,
  inicializarPinpad,
  listarPendentes,
} from "./agente-tef";

const BASE = "https://localhost:4090/v2";
const json = (body: unknown, status = 200) => new Response(body === undefined ? "" : JSON.stringify(body), { status });
const fetchMock = vi.fn<typeof fetch>();
const intervaloOriginal = CONFIG_AGENTE_TEF.intervaloMs;

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  CONFIG_AGENTE_TEF.intervaloMs = 0;
});
afterEach(() => {
  vi.unstubAllGlobals();
  CONFIG_AGENTE_TEF.intervaloMs = intervaloOriginal;
});

const chamada = (i: number) => {
  const [url, init] = fetchMock.mock.calls[i]!;
  return { url: String(url), init: init!, headers: init!.headers as Record<string, string> };
};

describe("agente TEF — transporte", () => {
  it("manda o token CRU no Authorization (sem Bearer) e valida o status", async () => {
    fetchMock.mockResolvedValue(json({ status: "Initialized", terminalInfo: { model: "PPC930" } }));
    const r = await consultarStatus("tok-123");
    expect(r).toEqual({ ok: true, dados: { inicializado: true, status: "Initialized", paymentInProgress: false, modelo: "PPC930", temTerminal: true } });
    expect(chamada(0).url).toBe(`${BASE}/status`);
    expect(chamada(0).headers.Authorization).toBe("tok-123");
  });

  it("timeout: aborta e devolve TIMEOUT", async () => {
    fetchMock.mockImplementation((_u, init) => new Promise((_r, rej) => init!.signal!.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError")))));
    const r = await consultarStatus("t", { timeoutMs: 20 });
    expect(r).toMatchObject({ ok: false, codigo: "TIMEOUT" });
  });

  it("agente fora do ar (TypeError do fetch) vira REDE com orientação", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const r = await consultarStatus("t");
    expect(r).toMatchObject({ ok: false, codigo: "REDE" });
    if (!r.ok) expect(r.mensagem).toMatch(/localhost:4090/);
  });

  it("resposta fora do esquema vira RESPOSTA_INVALIDA; erro HTTP com errors vira a mensagem", async () => {
    fetchMock.mockResolvedValueOnce(json({ semStatus: true }));
    expect(await consultarStatus("t")).toMatchObject({ ok: false, codigo: "RESPOSTA_INVALIDA" });
    fetchMock.mockResolvedValueOnce(json({ success: false, errors: [{ description: "Código de ativação inválido" }] }, 400));
    expect(await inicializarPinpad("t", {} as never)).toMatchObject({ ok: false, mensagem: "Código de ativação inválido" });
  });

  it("cancelamento pelo chamador (AbortSignal) devolve CANCELADO", async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    expect(await consultarStatus("t", { signal: ctrl.signal })).toMatchObject({ ok: false, codigo: "CANCELADO" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("agente TEF — autorização (polling)", () => {
  const corpo = { amount: 1050, paymentType: "Debit" as const, installmentType: "None" as const, installmentNumber: 1 };

  it("repete até a resposta final, traduz os status e aprova com o NSU", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ success: true, status: "CHECK_CARD_EVENT" }))
      .mockResolvedValueOnce(json({ success: true, status: "GETTING_PIN" }))
      .mockResolvedValueOnce(json({ success: true, isApproved: true, status: "FINISHED", charge: { nsu: "000777", amount: 1050, authorizationCode: "A1", brand: "VISA" } }));
    const status: string[] = [];
    const r = await autorizarPagamento("t", corpo, { onStatus: (_s, m) => status.push(m) });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.dados.nsu).toBe("000777");
      expect(r.dados.resposta.charge?.authorizationCode).toBe("A1");
    }
    expect(status).toEqual(["Insira ou aproxime o cartão...", "Digite a senha no pinpad...", "Transação finalizada!"]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(JSON.parse(String(chamada(0).init.body))).toEqual(corpo);
    expect(chamada(0).url).toBe(`${BASE}/charge/authorization`);
  });

  it("não para na 1ª resposta quando o agente omite `charge` (bug do legado)", async () => {
    fetchMock.mockResolvedValueOnce(json({ success: true, status: "PROCESSING_ONLINE" })).mockResolvedValueOnce(json({ success: false, status: "FINISHED", errors: [{ message: "Negada" }] }));
    const r = await autorizarPagamento("t", corpo);
    expect(r).toMatchObject({ ok: false, codigo: "NAO_APROVADA", mensagem: "Negada" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("aprovada sem NSU não é tratada como recusa comum", async () => {
    fetchMock.mockResolvedValueOnce(json({ success: true, isApproved: true, charge: { amount: 1 } }));
    expect(await autorizarPagamento("t", corpo)).toMatchObject({ ok: false, codigo: "APROVADA_SEM_NSU" });
  });

  it("falhas de rede seguidas no meio do polling → COMUNICACAO_PERDIDA; pontual é tolerada", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ success: true, status: "GETTING_PIN" }))
      .mockRejectedValueOnce(new TypeError("x"))
      .mockResolvedValueOnce(json({ success: true, status: "PROCESSING_ONLINE" }))
      .mockRejectedValue(new TypeError("x"));
    expect(await autorizarPagamento("t", corpo)).toMatchObject({ ok: false, codigo: "COMUNICACAO_PERDIDA" });
    expect(fetchMock).toHaveBeenCalledTimes(3 + CONFIG_AGENTE_TEF.falhasSeguidasMax);
  });

  it("estoura o número máximo de tentativas → TIMEOUT", async () => {
    fetchMock.mockResolvedValue(json({ success: true, status: "GETTING_PIN" }));
    expect(await autorizarPagamento("t", corpo, { maxTentativas: 3 })).toMatchObject({ ok: false, codigo: "TIMEOUT" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe("agente TEF — NSU por rota", () => {
  it("confirmação e desfazimento: NSU sem padding; busca: 9 dígitos; cancelamento admin: 9 dígitos", async () => {
    fetchMock.mockResolvedValueOnce(json({ confirmed: true, success: true }));
    expect((await confirmarTransacao("t", "12.345")).ok).toBe(true);
    expect(chamada(0).url).toBe(`${BASE}/charge/confirmation/12345`);

    fetchMock.mockResolvedValueOnce(json({ nsu: "000012345", amount: 100 }));
    expect((await buscarTransacaoPorNsu("t", "12345")).ok).toBe(true);
    expect(chamada(1).url).toBe(`${BASE}/charge/by-nsu/000012345`);

    fetchMock.mockResolvedValueOnce(json({ status: "FINISHED", canceled: true }));
    expect((await cancelarTransacao("t", "12345", { nsuNoveDigitos: true })).ok).toBe(true);
    expect(chamada(2).url).toBe(`${BASE}/charge/cancelation/by-id/000012345`);

    fetchMock.mockResolvedValueOnce(json({ status: "FINISHED", canceled: true }));
    expect((await cancelarTransacao("t", "12345")).ok).toBe(true);
    expect(chamada(3).url).toBe(`${BASE}/charge/cancelation/by-id/12345`);

    fetchMock.mockResolvedValueOnce(json({ status: "FINISHED" }));
    expect((await desfazerTransacao("t", "12345")).ok).toBe(true);
    expect(chamada(4).url).toBe(`${BASE}/charge/reversal/by-nsu/12345`);
  });

  it("busca sem `nsu` na resposta = não encontrada, com a mensagem do agente", async () => {
    fetchMock.mockResolvedValueOnce(json({ operatorMessage: "TRANSACAO INEXISTENTE" }, 404));
    expect(await buscarTransacaoPorNsu("t", "1")).toMatchObject({ ok: false, codigo: "NAO_ENCONTRADA", mensagem: "TRANSACAO INEXISTENTE" });
  });

  it("confirmação com erro HTTP falha", async () => {
    fetchMock.mockResolvedValueOnce(json({ errors: [{ message: "NSU não pendente" }] }, 400));
    expect(await confirmarTransacao("t", "1")).toMatchObject({ ok: false, mensagem: "NSU não pendente" });
  });
});

describe("agente TEF — cancelamento/desfazimento/pendentes/desativação", () => {
  it("erro -1950 (já cancelada) conta como sucesso", async () => {
    fetchMock.mockResolvedValueOnce(json({ status: "FINISHED", canceled: false, errors: [{ code: -1950, description: "TRANSACAO JÁ CANCELADA" }] }));
    const r = await cancelarTransacao("t", "1");
    expect(r).toMatchObject({ ok: true, dados: { jaCancelada: true } });
  });

  it("FINISHED sem cancelar = falha no cancelamento; erros fora de PROCESSING encerram", async () => {
    fetchMock.mockResolvedValueOnce(json({ status: "PROCESSING" })).mockResolvedValueOnce(json({ status: "FINISHED", canceled: false }));
    expect(await cancelarTransacao("t", "1")).toMatchObject({ ok: false, mensagem: "Cancelamento não confirmado." });
    fetchMock.mockResolvedValueOnce(json({ status: "WAITING_CARD", errors: [{ message: "Cartão removido" }] }));
    expect(await desfazerTransacao("t", "1")).toMatchObject({ ok: false, mensagem: "Cartão removido" });
  });

  it("lista pendentes com página 1 e 5 itens", async () => {
    fetchMock.mockResolvedValueOnce(json({ success: true, charges: [{ nsu: "1", amount: 100 }] }));
    const r = await listarPendentes("t");
    expect(r).toMatchObject({ ok: true, dados: [{ nsu: "1" }] });
    expect(chamada(0).url).toBe(`${BASE}/charge/pending?currentPage=1&pageSize=5`);
  });

  it("desativação: corpo null com 200 é sucesso; HTTP de erro falha", async () => {
    fetchMock.mockResolvedValueOnce(new Response("null", { status: 200 }));
    expect(await desativarPinpad("t")).toEqual({ ok: true, dados: null });
    fetchMock.mockResolvedValueOnce(new Response("", { status: 500 }));
    expect(await desativarPinpad("t")).toMatchObject({ ok: false, mensagem: "Erro HTTP 500" });
  });
});
