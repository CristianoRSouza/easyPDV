import { ApiError } from "./api-error";
import { apiClient, request } from "./api-client";
import { SESSION_EXPIRED_EVENT } from "./session-events";

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

describe("api-client", () => {
  it("chama o BFF em /api/pdv com JSON e same-origin", async () => {
    fetchMock.mockResolvedValue(json({ success: true }));
    await expect(apiClient.post("/caixa/abertura", { a: 1 })).resolves.toEqual({ success: true });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/pdv/caixa/abertura");
    expect(init?.method).toBe("POST");
    expect(init?.credentials).toBe("same-origin");
    expect(init?.body).toBe(JSON.stringify({ a: 1 }));
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
    expect(new Headers(init?.headers).get("authorization")).toBeNull();
  });

  it("devolve o corpo JSON em não-2xx vindo da API (o legado decide pelo success)", async () => {
    fetchMock.mockResolvedValue(json({ success: false, erro: "Usuário não encontrado" }, 404));
    await expect(apiClient.get("/auth/usuario/99")).resolves.toEqual({ success: false, erro: "Usuário não encontrado" });
  });

  it("401 avisa sessão expirada e lança", async () => {
    const listener = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, listener);
    fetchMock.mockResolvedValue(json({ success: false, msgErro: "Sessão expirada." }, 401));
    await expect(apiClient.get("/caixa/status")).rejects.toMatchObject({ status: 401, code: "sessao_expirada" });
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener(SESSION_EXPIRED_EVENT, listener);
  });

  it("erro gerado pelo BFF (502) lança ApiError com a mensagem", async () => {
    fetchMock.mockResolvedValue(json({ success: false, code: "api_indisponivel", erro: "Não foi possível contactar o servidor do PDV." }, 502, { "x-pdv-origem": "bff" }));
    const error = await apiClient.get("/status").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 502, code: "api_indisponivel", message: "Não foi possível contactar o servidor do PDV." });
  });

  it("não-2xx sem corpo JSON lança", async () => {
    fetchMock.mockResolvedValue(new Response("<html>", { status: 500 }));
    await expect(apiClient.get("/x")).rejects.toMatchObject({ status: 500, code: "http_500" });
  });

  it("falha de rede vira ApiError status 0", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(request("/status")).rejects.toMatchObject({ status: 0, code: "rede" });
  });
});
