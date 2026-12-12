# easyPDV V2 — web (`apps/web`)

Next.js 16 + React 19, porta 3000. Visual **Navy Trust** (escuro), copiado do EasyFoodManager-V2.
O navegador só fala com o próprio Next; o Next (BFF) fala com a API Nest (`API_INTERNAL_URL`).

## Estrutura

```
src/
├── proxy.ts                         middleware do Next 16: sem cookie de sessão → /login
├── app/
│   ├── layout.tsx, providers.tsx    fontes, globals.css, QueryClient + Tooltip + Toaster (sonner)
│   ├── login/page.tsx               login em 2 etapas (código → senha) + terminal da máquina
│   ├── logout/page.tsx              encerra a sessão e volta ao login (o "/encerrar" do legado)
│   ├── (pdv)/layout.tsx             casca autenticada (PdvShell)
│   ├── (pdv)/page.tsx               frente de caixa: caixa fechado → abrir; aberto → placeholder
│   └── api/
│       ├── pdv/[...caminho]/route.ts   repasse para a API com o Bearer do cookie
│       └── session/{route,login,logout}  sessão (quem está logado, entrar, sair)
├── server/                          só servidor (`import "server-only"`)
│   ├── config.ts                    lê API_INTERNAL_URL, SESSION_COOKIE_SECURE, timeouts
│   ├── backend/{api-fetch,encaminhar,respostas}.ts
│   └── session/{cookie-names,cookies,jwt-claims,sessao}.ts
├── shared/
│   ├── http/{api-client,api-error,query-client,session-events}.ts
│   ├── format/                      CNPJ, centavos, pad6
│   └── ui/                          primitivas shadcn (copiadas do Manager V2) + TecladoNumerico
└── modules/<dominio>/{api,components,hooks}
    ├── sessao     login, logout, operador atual, listener de sessão expirada
    ├── terminal   cookie `pdv_terminal` + diálogo de configuração
    ├── loja       GET /loja/pdv
    ├── status     GET /status (polling 15 s) + ServerStatusAlert
    ├── caixa      GET /caixa/status (30 s), GET/POST /caixa/abertura, CaixaFechado, AbrirCaixaDialog
    └── pdv        casca: PdvShell, PdvHeader, PdvSidebar, nav-items, ponte de ações do menu
```

Regras:
- Só a camada `api/` de cada módulo chama o `api-client`. Componentes usam hooks; nunca fazem `fetch`.
- Tipos das respostas vêm de `@easypdv/shared` (`import type`). O contrato de `/api/session*` é do BFF e
  fica em `modules/sessao/api/tipos.ts`.
- Toasts: só `sonner`.

## Sessão

```
navegador                       Next (BFF)                              API Nest
─────────                       ──────────                              ────────
GET  /api/pdv/auth/usuario/12 ─► repassa (sem Bearer, rota pública) ──► 200 {success,codigoOperador,...}
POST /api/session/login       ─► POST /auth/login {codigoOperador,senha,codigo_terminal}
     {codigoOperador,senha,                                         ◄── {success:true, token, ...}
      codigoTerminal}            Set-Cookie pdv_at=<jwt>; HttpOnly; SameSite=Strict; Path=/; Max-Age=exp-agora
                            ◄── {success:true, operador:{codigoOperador,nomeOperador,codigoTerminal,codigoLoja}}
GET  /api/pdv/caixa/status    ─► Authorization: Bearer <cookie pdv_at> ► ...
```

- **O token nunca chega ao navegador.** `POST /api/pdv/auth/login` é bloqueado no repasse (404), porque a
  resposta traria o token no corpo.
- `GET /api/session` lê as claims do token (sem validar a assinatura; só para exibir). `POST /api/session/logout`
  apaga o cookie (204).
- Repasse (`/api/pdv/*`): copia método, query e corpo; só `accept`/`content-type` vão à API e só
  `content-type`/`content-disposition`/`cache-control` voltam. Status e corpo da API passam **intactos**
  (o legado decide pelo `success` do corpo).
- Token vencido no cookie → 401 sem chamar a API. **401 da API** → apaga o cookie e responde 401.
- **Rede/timeout** → 502 `{ success:false, statusCode:502, code:"api_indisponivel"|"api_timeout", msgErro, erro }`
  com o cabeçalho `x-pdv-origem: bff`. Timeout padrão 20 s; `/nfce/emitir` e `/nfce/cancelar`, 90 s.
- Cookie `Secure`: ligado com `NODE_ENV=production`, ou forçado por `SESSION_COOKIE_SECURE=true|false`.

### Cliente do navegador (`shared/http/api-client.ts`)
- 2xx → corpo JSON.
- 401 → dispara `pdv:sessao-expirada`; o `SessionExpiredListener` limpa o cache e vai para `/login?expired=1`.
- Erro gerado pelo BFF (`x-pdv-origem: bff`) → lança `ApiError` (infraestrutura).
- Outro não-2xx **com corpo JSON** → devolve o corpo, como o legado (rotas.md §0.3).
- Não-2xx sem JSON ou falha de rede → lança `ApiError`.
- `/api/session/login` não dispara o aviso de sessão expirada (401 ali é credencial recusada).

### Terminal da máquina (decisões.md item 10)
Cookie comum `pdv_terminal` (não é segredo; `SameSite=Strict`, `Path=/`, 10 anos). Sem ele, a tela de login abre
o diálogo "Terminal desta máquina" e não deixa continuar; o selo "Terminal N · alterar" reabre o diálogo.
O BFF envia o terminal como `codigo_terminal` (nome do `authLoginRequisicao` do shared) e, se o corpo não
trouxer, usa o cookie.

## Casca do PDV
- **Header** (porta do `Header.tsx`): status do servidor (ícone), razão social e CNPJ (`/loja/pdv`), controle do caixa,
  data/hora de Brasília, terminal (nome vindo de `/caixa/abertura` com o caixa aberto) e operador.
- **ServerStatusAlert**: faixa vermelha quando `/status` falha, com "Tentar novamente". "Online" = a chamada voltou
  da API (como no legado); 502 do BFF = offline.
- **Sidebar** (porta do `AppSidebar.tsx`): grupos Caixa / Vendas / TEF / Fiscal / Sistema. Itens sem tela aparecem
  desabilitados "(em breve)". "Nova venda", "Cancelar venda" e "Administrativo TEF" ficam habilitados quando a tela
  de venda os registra com `useRegistrarAcaoMenu(id, executar, habilitada)`; `setBloquearSaida(true)` desabilita o
  Logout com venda aberta (regra do legado).
- **Caixa fechado → Abrir caixa**: diálogo com terminal, data/hora do servidor, próximo controle, saldo anterior e
  reforço digitado em centavos (toque ou teclado físico: dígitos, Backspace, Delete, Enter).

## Rodar

```
cd apps/web
cp .env.example .env.local     # ajuste API_INTERNAL_URL se a API não estiver em localhost:8888
npm run dev                    # http://localhost:3000 (precisa da API: npm run dev:api na raiz)
npx vitest run                 # testes (fetch mockado; não precisa da API)
npx tsc --noEmit
npx next build
```
