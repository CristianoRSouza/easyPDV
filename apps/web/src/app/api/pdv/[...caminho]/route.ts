import type { NextRequest } from "next/server";
import { encaminhar } from "@/server/backend/encaminhar";

type Context = { params: Promise<{ caminho: string[] }> };

// Nada aqui pode ser cacheado: cada chamada carrega a sessão do operador.
export const dynamic = "force-dynamic";

async function handler(request: NextRequest, { params }: Context): Promise<Response> {
  const { caminho } = await params;
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  return encaminhar({
    method: request.method,
    segments: caminho,
    search: request.nextUrl.search,
    headers: request.headers,
    body: hasBody ? await request.arrayBuffer() : null,
  });
}

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
