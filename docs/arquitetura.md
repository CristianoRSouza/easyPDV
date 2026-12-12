# easyPDV V2 — arquitetura

Reescrita do PDV legado (`Desktop\easyPDVvelho`: React/Vite/Lovable no front e um servidor Delphi/Horse em `localhost:8888`, sobre Firebird) para **NestJS + Next.js**, com **Postgres**.

O legado fica intocado. Esta pasta não tem git.

## Monorepo

```
easyPDVV2/
├── packages/shared/   contratos Zod (requisição/resposta) usados pela API e pelo web
├── apps/api/          NestJS 12 — porta 8888, prefixo /api (mesmo endereço do Delphi)
│   ├── db/migrations  SQL versionado (imutável depois de aplicado)
│   ├── db/seeds       dados de demonstração/teste
│   └── src/modules/<dominio>/{domain,application,infrastructure,http}
├── apps/web/          Next.js 16 + React 19 — porta 3000
│   └── src/modules/<dominio>/{api,components,hooks}
└── docs/              inventário do legado, decisões, verificação
```

## Decisões

| Tema | Decisão | Por quê |
|---|---|---|
| Banco | Schema **`pdv`** no Postgres local (`easyfood`, contêiner `easyfoodmanager-api-postgres`, porta 5433). Nomes em inglês, snake_case, padrão EasyFood. | O backup recebido só tinha `cbs_legal_basis`. As tabelas do PDV (Firebird `TBL_*`) não existiam no PG. O usuário escolheu criar o schema do zero. |
| Acesso a dados | `pg` com SQL escrito à mão, em repositórios. Sem ORM. | Mesmo padrão do easySyncV2 e do easyIAV2. O SQL fica visível e revisável. |
| Migrações | `apps/api/scripts/migrate.mjs`: um arquivo por vez, numa transação, com checksum em `pdv.schema_migrations`. | Migração aplicada não se edita, se corrige com um arquivo novo. |
| Contrato HTTP | **Compatível com o front legado**: mesmas rotas, campos e envelopes (`success`, `statusCode`, `msgErro`, `data`…). | O front antigo roda contra a API nova. É a prova de paridade. |
| Autenticação | JWT HS256 (`jose`), Bearer, emitido no `/api/auth/login`. Guard global; `@Publico()` libera rotas. 401 = sessão expirada. | Mesmo fluxo do legado, que guardava `authToken` e mandava Bearer. |
| Sessão no web | O BFF do Next guarda o token em cookie **httpOnly**. O navegador nunca vê o token. | O legado deixava o token no `localStorage`, exposto a XSS. |
| Dinheiro | `numeric(14,2)` no banco e centavos inteiros nas contas da API. | Evita os erros de arredondamento que somas em float causavam. |
| Hardware (TEF, balança, impressora, SEFAZ) | Portas (interfaces) na API com adaptador **simulado** por padrão. O TEF local (`https://localhost:4090/v2`) continua sendo chamado pelo navegador. | O Delphi falava com DLLs, ACBr e a serial, que não existem aqui. A troca pelo adaptador real fica isolada. |
| Validação | Zod 4 nos contratos do `@easypdv/shared`, validados na borda (controller). | Um esquema só para a API e o web. |
| Visual | Design system **"Navy Trust"** dos outros projetos: escuro, primary `210 75% 58%`, Sora nos títulos e Manrope no texto, lucide, sonner. Tokens, `tailwind.config.ts` e `shared/ui/primitives` copiados do **EasyFoodManager-V2** (`Desktop\oficiais`). As telas mantêm o fluxo e a organização do PDV antigo, com o visual padrão da casa. | Pedido do usuário (2026-12-10): "não sair muito do padrão". |
| Testes | Vitest na API (serviços instanciados à mão, sem `@nestjs/testing`) e no web (Testing Library). Testes de repositório contra o PG real, num schema descartável. | Vale o que já deu certo nos outros V2. |

## Rodar

```
# 1. banco (uma vez)
docker start easyfoodmanager-api-postgres
cd apps/api && cp .env.example .env    # ajuste JWT_SECRET
npm run db:migrate && npm run db:seed
npm run db:test                         # banco easypdv_test (schema, seeds e credenciais em docs/banco.md)

# 2. API e web
npm run dev:api     # http://localhost:8888/api
npm run dev:web     # http://localhost:3000
```

O `npm install` precisa de `legacy-peer-deps` por causa do bug `edgesOut` do npm 10 com workspaces. O `.npmrc` da raiz já liga essa opção.
