// @vitest-environment node
import { NextRequest } from "next/server";
import { fakeJwt, agoraSec, tokenValido } from "@/test/jwt";

const pdvRoute = await import("./pdv/[...caminho]/route");
const { POST: login } = await import("./session/login/route");
const { POST: logout } = await import("./session/logout/route");
const { GET: sessao } = await import("./session/route");

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("API_INTERNAL_URL", "http://api.teste:8888/api/");
  vi.stubEnv("SESSION_COOKIE_SECURE", "false");
  vi.stubEnv("API_TIMEOUT_MS", "");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function pdv(method: string, caminho: string[], init: { search?: string; body?: unknown; cookie?: string } = {}) {
  const url = `http://pdv.local/api/pdv/${caminho.join("/")}${init.search ?? ""}`;
  const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json", "x-forwarded-for": "1.2.3.4" };
  if (init.cookie) headers.cookie = init.cookie;
  const request = new NextRequest(url, { method, headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
  const handler = (pdvRoute as unknown as Record<string, (r: NextRequest, c: { params: Promise<{ caminho: string[] }> }) => Promise<Response>>)[method]!;
  return handler(request, { params: Promise.resolve({ caminho }) });
}

const lastCall = () => {
  const [url, init] = fetchMock.mock.calls.at(-1)!;
  return { url: String(url), init: init!, headers: new Headers(init!.headers) };
};

describe("BFF /api/pdv/[...caminho]", () => {
  it("repassa método, query e corpo, com o Bearer do cookie httpOnly", async () => {
    const token = tokenValido();
    fetchMock.mockResolvedValue(json({ success: true, aberto: true, n_controlecaixa: 345 }));
    const response = await pdv("POST", ["caixa", "abertura"], { search: "?x=1&y=2", body: { codigoOperador: 12, suprimentoInicial: 10 }, cookie: `pdv_at=${token}; outro=1` });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, aberto: true, n_controlecaixa: 345 });
    const call = lastCall();
    expect(call.url).toBe("http://api.teste:8888/api/caixa/abertura?x=1&y=2");
    expect(call.init.method).toBe("POST");
    expect(call.headers.get("authorization")).toBe(`Bearer ${token}`);
    expect(call.headers.get("content-type")).toBe("application/json");
    // Nada além do permitido atravessa: nem cookie nem cabeçalhos arbitrários.
    expect(call.headers.get("cookie")).toBeNull();
    expect(call.headers.get("x-forwarded-for")).toBeNull();
    expect(new TextDecoder().decode(call.init.body as ArrayBuffer)).toBe(JSON.stringify({ codigoOperador: 12, suprimentoInicial: 10 }));
  });

  it("GET vai sem corpo; PUT também é repassado", async () => {
    fetchMock.mockResolvedValue(json({ ok: 1 }));
    await pdv("GET", ["loja", "pdv"], { cookie: `pdv_at=${tokenValido()}` });
    expect(lastCall().init.body).toBeNull();
    await pdv("PUT", ["venda", "item"], { body: { quantidade: 2 }, cookie: `pdv_at=${tokenValido()}` });
    expect(lastCall().init.method).toBe("PUT");
  });

  it("sem cookie segue sem Authorization (rotas públicas como /status)", async () => {
    fetchMock.mockResolvedValue(json({ status: "online" }));
    const response = await pdv("GET", ["status"]);
    expect(response.status).toBe(200);
    expect(lastCall().headers.get("authorization")).toBeNull();
  });

  it("não-2xx com corpo JSON passa intacto (o legado decide pelo success)", async () => {
    fetchMock.mockResolvedValue(json({ success: false, erro: "Terminal não encontrado: 9", aberto: false }, 404));
    const response = await pdv("GET", ["caixa", "status"], { cookie: `pdv_at=${tokenValido()}` });
    expect(response.status).toBe(404);
    expect(response.headers.get("x-pdv-origem")).toBeNull();
    expect(await response.json()).toEqual({ success: false, erro: "Terminal não encontrado: 9", aberto: false });
  });

  it("401 da API apaga o cookie e responde 401", async () => {
    fetchMock.mockResolvedValue(json({ success: false, statusCode: 401, msgErro: "Sessão expirada. Faça login novamente." }, 401));
    const response = await pdv("GET", ["caixa", "status"], { cookie: `pdv_at=${tokenValido()}` });
    expect(response.status).toBe(401);
    const setCookie = response.headers.getSetCookie();
    expect(setCookie).toHaveLength(1);
    expect(setCookie[0]).toMatch(/^pdv_at=; /);
    expect(setCookie[0]).toContain("Max-Age=0");
    expect(await response.json()).toMatchObject({ success: false, statusCode: 401 });
  });

  it("token vencido nem chega à API: 401 e cookie apagado", async () => {
    const vencido = fakeJwt({ sub: "12", nm: "MARIA", exp: agoraSec() - 10 });
    const response = await pdv("GET", ["caixa", "status"], { cookie: `pdv_at=${vencido}` });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(response.status).toBe(401);
    expect(response.headers.getSetCookie()[0]).toContain("Max-Age=0");
  });

  it("erro de rede vira 502 com JSON em PT-BR", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const response = await pdv("GET", ["status"]);
    expect(response.status).toBe(502);
    expect(response.headers.get("x-pdv-origem")).toBe("bff");
    const body = await response.json();
    expect(body).toMatchObject({ success: false, statusCode: 502, code: "api_indisponivel" });
    expect(body.erro).toMatch(/Não foi possível contactar o servidor do PDV/);
  });

  it("timeout vira 502 com mensagem de demora", async () => {
    vi.stubEnv("API_TIMEOUT_MS", "20");
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );
    const response = await pdv("GET", ["produtos", "pdv"], { cookie: `pdv_at=${tokenValido()}` });
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ code: "api_timeout", erro: expect.stringMatching(/demorou demais/) });
  });

  it("recusa caminho com '..' e bloqueia POST /auth/login (o token iria ao navegador)", async () => {
    expect((await pdv("GET", ["caixa", ".."])).status).toBe(400);
    const bloqueado = await pdv("POST", ["auth", "login"], { body: { codigoOperador: 1, senha: "1" } });
    expect(bloqueado.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("não devolve Set-Cookie vindo da API", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200, headers: { "content-type": "application/json", "set-cookie": "x=1" } }));
    const response = await pdv("GET", ["status"]);
    expect(response.headers.getSetCookie()).toEqual([]);
  });
});

describe("/api/session", () => {
  const post = (url: string, body: unknown, cookie?: string) =>
    new NextRequest(url, { method: "POST", body: JSON.stringify(body), headers: cookie ? { cookie } : {} });

  it("login ok chama /auth/login com o terminal, grava o cookie e não devolve o token", async () => {
    const token = tokenValido();
    fetchMock.mockResolvedValue(json({ success: true, token, codigoOperador: 12, nomeOperador: "MARIA" }));
    const response = await login(post("http://pdv.local/api/session/login", { codigoOperador: 12, senha: "1234", codigoTerminal: 7 }));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ success: true, operador: { codigoOperador: 12, nomeOperador: "MARIA", codigoTerminal: 7, codigoLoja: 1 } });
    expect(JSON.stringify(body)).not.toContain(token);

    const call = lastCall();
    expect(call.url).toBe("http://api.teste:8888/api/auth/login");
    expect(JSON.parse(call.init.body as string)).toEqual({ codigoOperador: 12, senha: "1234", codigo_terminal: 7 });

    const [cookie] = response.headers.getSetCookie();
    expect(cookie).toContain(`pdv_at=${token}`);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain("Path=/");
    expect(cookie).not.toContain("Secure");
    expect(Number(/Max-Age=(\d+)/.exec(cookie!)![1])).toBeGreaterThan(3500);
  });

  it("login usa o terminal do cookie pdv_terminal quando o corpo não traz", async () => {
    fetchMock.mockResolvedValue(json({ success: true, token: tokenValido() }));
    await login(post("http://pdv.local/api/session/login", { codigoOperador: 12, senha: "1" }, "pdv_terminal=3"));
    expect(JSON.parse(lastCall().init.body as string).codigo_terminal).toBe(3);
  });

  it("login sem terminal responde 400 sem chamar a API", async () => {
    const response = await login(post("http://pdv.local/api/session/login", { codigoOperador: 12, senha: "1" }));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "terminal_nao_configurado" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("senha errada (200 success:false) repassa o erro sem gravar cookie", async () => {
    fetchMock.mockResolvedValue(json({ success: false, erro: "Senha inválida" }));
    const response = await login(post("http://pdv.local/api/session/login", { codigoOperador: 12, senha: "x", codigoTerminal: 7 }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: false, erro: "Senha inválida" });
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("Secure no cookie quando ligado", async () => {
    vi.stubEnv("SESSION_COOKIE_SECURE", "true");
    fetchMock.mockResolvedValue(json({ success: true, token: tokenValido() }));
    const response = await login(post("http://pdv.local/api/session/login", { codigoOperador: 12, senha: "1", codigoTerminal: 7 }));
    expect(response.headers.getSetCookie()[0]).toContain("Secure");
  });

  it("login com API fora do ar responde 502", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const response = await login(post("http://pdv.local/api/session/login", { codigoOperador: 12, senha: "1", codigoTerminal: 7 }));
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ code: "api_indisponivel" });
  });

  it("GET /api/session devolve o operador do cookie; sem cookie é 401", async () => {
    const ok = await sessao(new NextRequest("http://pdv.local/api/session", { headers: { cookie: `pdv_at=${tokenValido()}` } }));
    expect(await ok.json()).toEqual({ success: true, operador: { codigoOperador: 12, nomeOperador: "MARIA", codigoTerminal: 7, codigoLoja: 1 } });
    const semCookie = await sessao(new NextRequest("http://pdv.local/api/session"));
    expect(semCookie.status).toBe(401);
  });

  it("logout responde 204 e apaga o cookie", async () => {
    const response = await logout();
    expect(response.status).toBe(204);
    expect(response.headers.getSetCookie()[0]).toMatch(/^pdv_at=; .*Max-Age=0/);
  });
});
