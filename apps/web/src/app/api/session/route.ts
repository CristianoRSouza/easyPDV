import type { NextRequest } from "next/server";
import { sessaoAtual } from "@/server/session/sessao";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return sessaoAtual(request.headers.get("cookie"));
}
