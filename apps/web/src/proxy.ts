import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/server/session/cookie-names";

const PUBLIC_PATHS = ["/login"];

/**
 * Conveniência, não segurança: sem cookie de sessão, o operador nem chega a carregar o PDV.
 * Quem autoriza de verdade é a API, em toda chamada repassada pelo BFF.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.includes(pathname)) return NextResponse.next();
  if (request.cookies.get(SESSION_COOKIE)?.value) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|robots.txt).*)"],
};
