// @vitest-environment node
import { NextRequest } from "next/server";
import { proxy } from "./proxy";

const req = (path: string, cookie?: string) => new NextRequest(`http://pdv.local${path}`, { headers: cookie ? { cookie } : {} });

describe("proxy", () => {
  it("sem cookie de sessão redireciona as páginas para /login", () => {
    const response = proxy(req("/"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://pdv.local/login");
  });

  it("com cookie de sessão deixa passar", () => {
    const response = proxy(req("/", "pdv_at=abc"));
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("/login é público", () => {
    expect(proxy(req("/login")).headers.get("x-middleware-next")).toBe("1");
  });

  it("o cookie do terminal não vale como sessão", () => {
    expect(proxy(req("/", "pdv_terminal=7")).status).toBe(307);
  });
});
