import type { NextRequest } from "next/server";
import { login } from "@/server/session/sessao";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  return login(body, request.headers.get("cookie"));
}
