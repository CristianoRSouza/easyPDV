import { act, renderHook, waitFor } from "@testing-library/react";
import { AGENTE, PINPAD_BODY, Provedores, ambienteTef, json, semEsperas } from "../test-utils";
import { usePinpadTEF } from "./use-pinpad-tef";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));

beforeEach(() => {
  semEsperas();
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

const montar = (ativo = true) => renderHook(({ a }) => usePinpadTEF({ ativo: a }), { initialProps: { a: ativo }, wrapper: Provedores });

describe("usePinpadTEF", () => {
  it("ativa no backend com o terminal da SESSÃO e pula o init quando o pinpad já está inicializado", async () => {
    const amb = ambienteTef();
    vi.stubGlobal("fetch", vi.fn(amb.fetchImpl));
    const { result } = montar();
    await waitFor(() => expect(result.current.conectado).toBe(true));
    expect(result.current.titulo).toBe("Aditum TEF");
    expect(result.current.token).toBe("tok-aditum");
    expect(result.current.painel).toEqual({ estado: "sucesso", mensagem: "Pinpad PPC930 conectado" });
    expect(amb.chamadasDe("POST /api/pdv/venda/tef/ativar-pinpad")[0]!.body).toEqual({ codigo_terminal: 7, CodigoLoja: 1 });
    expect(amb.chamadasDe(`POST ${AGENTE}/pinpad/init`)).toHaveLength(0);
    expect(amb.chamadasDe(`GET ${AGENTE}/status`)[0]!.headers.Authorization).toBe("tok-aditum");
  });

  it("não inicializado → POST /pinpad/init com o pinpad_body do backend", async () => {
    const amb = ambienteTef({
      [`GET ${AGENTE}/status`]: () => json({ status: "NotInitialized" }),
      [`POST ${AGENTE}/pinpad/init`]: () => json({ success: true, terminalInfo: { model: "D200" }, merchantInfo: { fantasyName: "LOJA X" } }),
    });
    vi.stubGlobal("fetch", vi.fn(amb.fetchImpl));
    const { result } = montar();
    await waitFor(() => expect(result.current.conectado).toBe(true));
    expect(amb.chamadasDe(`POST ${AGENTE}/pinpad/init`)[0]!.body).toEqual(PINPAD_BODY);
    expect(result.current.painel.mensagem).toBe("Pinpad D200 conectado - LOJA X");
  });

  it("erro no ativar-pinpad mostra a mensagem do backend; Reconectar tenta de novo", async () => {
    let falhar = true;
    const amb = ambienteTef({
      "POST /api/pdv/venda/tef/ativar-pinpad": () =>
        falhar
          ? json({ success: false, statuscode: 404, msgerro: "TEF não configurado para o terminal" }, 404)
          : json({ success: true, statuscode: 200, msgerro: "", titulo_solucao_tef: "TEF", aditum_token: "t2", pinpad_body: JSON.stringify(PINPAD_BODY) }),
    });
    vi.stubGlobal("fetch", vi.fn(amb.fetchImpl));
    const { result } = montar();
    await waitFor(() => expect(result.current.conexao).toBe("erro"));
    expect(result.current.painel).toEqual({ estado: "erro", mensagem: "TEF não configurado para o terminal" });
    falhar = false;
    await act(async () => {
      await result.current.conectar();
    });
    expect(result.current.conectado).toBe(true);
  });

  it("agente fora do ar: erro com orientação", async () => {
    const amb = ambienteTef({
      [`GET ${AGENTE}/status`]: () => Promise.reject(new TypeError("Failed to fetch")),
      [`POST ${AGENTE}/pinpad/init`]: () => Promise.reject(new TypeError("Failed to fetch")),
    });
    vi.stubGlobal("fetch", vi.fn(amb.fetchImpl));
    const { result } = montar();
    await waitFor(() => expect(result.current.conexao).toBe("erro"));
    expect(result.current.painel.mensagem).toMatch(/agente TEF/);
  });

  it("carga de tabelas força o init sem consultar o status; fechar descarta o token", async () => {
    const amb = ambienteTef({ [`POST ${AGENTE}/pinpad/init`]: () => json({ success: true, terminalInfo: { model: "D200" } }) });
    vi.stubGlobal("fetch", vi.fn(amb.fetchImpl));
    const { result, rerender } = montar();
    await waitFor(() => expect(result.current.conectado).toBe(true));
    const statusAntes = amb.chamadasDe(`GET ${AGENTE}/status`).length;
    let r: { ok: boolean } | undefined;
    await act(async () => {
      r = await result.current.carregarTabelas();
    });
    expect(r?.ok).toBe(true);
    expect(amb.chamadasDe(`GET ${AGENTE}/status`)).toHaveLength(statusAntes);
    expect(result.current.painel.mensagem).toBe("Tabelas carregadas! Pinpad D200 inicializado.");
    rerender({ a: false });
    expect(result.current.token).toBeNull();
  });
});
