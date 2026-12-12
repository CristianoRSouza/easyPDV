/**
 * Utilitários dos testes do módulo TEF: agente local e backend simulados no mesmo `fetch`.
 * Só é importado por arquivos `*.test.tsx`.
 */
import { useEffect, useState, type ReactNode } from "react";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AcoesMenuProvider } from "@/modules/pdv/hooks/acoes-menu";
import { VendaProvider, useVenda, type VendaAberta } from "@/modules/venda/hooks/venda-context";
import { CONFIG_AGENTE_TEF } from "./api/agente-tef";
import { CONFIG_RETENTATIVA } from "./lib/retentativa";

export const AGENTE = "https://localhost:4090/v2";
export const VENDA: VendaAberta = { n_controlecaixa: 5, n_codigocupom: 10 };

export const PINPAD_BODY = {
  applicationName: "EasyPDV",
  applicationVersion: "2.0",
  cnpj: "12345678000190",
  activationCode: "ABC",
  contactless: true,
  pinpadMessages: { approvedMessage: "OK", declinedMessage: "NEG", initializationMessage: "INI", processingMessage: "PROC" },
};

export const json = (body: unknown, status = 200) =>
  new Response(body === undefined ? "" : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

type Handler = (init: RequestInit | undefined, url: string) => Response | Promise<Response>;

export interface Chamada {
  chave: string;
  url: string;
  body: unknown;
  headers: Record<string, string>;
}

/**
 * Roteia por "MÉTODO caminho" — backend pelo caminho do BFF (`/api/pdv/...`), agente pela
 * URL completa sem query. Rotas padrão: sessão, loja, ativar-pinpad, status inicializado,
 * pendentes vazias, eventos ok. Cada teste sobrescreve o que precisa.
 */
export function ambienteTef(rotas: Record<string, Handler> = {}) {
  const chamadas: Chamada[] = [];
  const padrao: Record<string, Handler> = {
    "GET /api/session": () => json({ success: true, operador: { codigoOperador: 12, nomeOperador: "MARIA", codigoTerminal: 7, codigoLoja: 1 } }),
    "GET /api/pdv/loja/pdv": () => json({ success: true, loja: { codigoLoja: 1, razaoSocial: "LOJA", cnpj: "12345678000190" } }),
    "POST /api/pdv/venda/tef/ativar-pinpad": () =>
      json({ success: true, statuscode: 200, msgerro: "", titulo_solucao_tef: "Aditum TEF", aditum_token: "tok-aditum", pinpad_body: JSON.stringify(PINPAD_BODY) }),
    [`GET ${AGENTE}/status`]: () => json({ status: "Initialized", terminalInfo: { model: "PPC930" } }),
    [`GET ${AGENTE}/charge/pending`]: () => json({ success: true, charges: [] }),
    "POST /api/pdv/tef/eventos": () => json({ success: true, statuscode: 200, msgerro: "", id_evento: "ev-1" }),
  };
  const todas = { ...padrao, ...rotas };
  const fetchImpl = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const chave = `${init?.method ?? "GET"} ${url.split("?")[0]}`;
    let body: unknown;
    try {
      body = init?.body ? JSON.parse(String(init.body)) : undefined;
    } catch {
      body = init?.body;
    }
    chamadas.push({ chave, url, body, headers: (init?.headers ?? {}) as Record<string, string> });
    const h = todas[chave];
    if (!h) throw new Error(`fetch inesperado: ${chave}`);
    return h(init, url);
  };
  const chamadasDe = (chave: string) => chamadas.filter((c) => c.chave === chave);
  return { fetchImpl, chamadas, chamadasDe };
}

/** Sem esperas reais entre tentativas/polling. */
export function semEsperas() {
  CONFIG_AGENTE_TEF.intervaloMs = 0;
  CONFIG_RETENTATIVA.esperasMs = [0];
}

function DefinirVenda({ venda }: { venda: VendaAberta | null }) {
  const { definirVenda } = useVenda();
  useEffect(() => definirVenda(venda), [venda, definirVenda]);
  return null;
}

export function Provedores({ children, venda = VENDA }: { children: ReactNode; venda?: VendaAberta | null }) {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }));
  return (
    <QueryClientProvider client={queryClient}>
      <AcoesMenuProvider>
        <VendaProvider>
          <DefinirVenda venda={venda} />
          {children}
        </VendaProvider>
      </AcoesMenuProvider>
    </QueryClientProvider>
  );
}

export function renderTef(ui: ReactNode, venda: VendaAberta | null = VENDA) {
  return render(<Provedores venda={venda}>{ui}</Provedores>);
}

/** Promise controlada de fora (para segurar uma resposta do agente no meio do teste). */
export function adiado<T>() {
  let resolver!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolver = r));
  return { promise, resolver };
}
