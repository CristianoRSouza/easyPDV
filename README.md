# EasyPDV V2

Frente de caixa (PDV) do EasyFood, reescrita do `easyPDVvelho` (front Lovable + servidor Delphi)
em **NestJS + Next.js**, com schema `pdv` novo no PostgreSQL e o design Navy Trust dos outros
projetos V2.

| Pasta | O que é |
|---|---|
| `packages/shared` | Contratos Zod usados pela API e pelo web |
| `apps/api` | API NestJS 12 (porta 8888, prefixo `/api`), SQL cru com `pg`, JWT |
| `apps/web` | Next.js 16: telas do PDV e BFF (`/api/pdv/*`) com cookie httpOnly |
| `docs/` | Arquitetura, decisões, inventário do legado e pendências |

A API responde nas **mesmas rotas e envelopes** do servidor Delphi, então o front antigo também roda
contra ela (veja "Paridade" abaixo).

## Pré-requisitos

- Node 22.12+ e npm
- PostgreSQL acessível (em desenvolvimento: o container `easyfoodmanager-api-postgres`, porta 5433)

## Primeira execução

```bash
npm install                      # o .npmrc já liga legacy-peer-deps
cp apps/api/.env.example apps/api/.env   # ajuste DATABASE_URL e gere um JWT_SECRET (32+ caracteres)
cp apps/web/.env.example apps/web/.env.local
npm run build:shared
npm run db:migrate               # cria o schema pdv
npm run db:seed                  # dados de referência + demo
```

## Rodar

```bash
npm run dev:api                  # http://localhost:8888/api
npm run dev:web                  # http://localhost:3000
```

Na primeira vez o navegador pede o terminal (use 8) e depois o login.

Operadores da demo:

| Código | Nome | Senha | Nível |
|---|---|---|---|
| 1 | MARIA OLIVEIRA | 1234 | Operador |
| 2 | JOAO PEREIRA | 4321 | Operador |
| 5 | CARLOS MENDES | 9999 | Supervisor |
| 6 | ANA SOUZA | 8888 | Gerente |

Cancelar venda exige liberação **dupla** (dois liberadores diferentes, ex.: 5 e depois 6).

## Testes e gates

```bash
npm run db:test                  # cria/atualiza o banco easypdv_test (TEST_DATABASE_URL)
npm test                         # shared + API (banco real) + web
npm run typecheck
npm run build
```

## Paridade com o front antigo

Suba a API com `EXIGIR_LIBERACAO=false` (o Delphi não exigia liberação no servidor) e rode o front
do `easyPDVvelho` com `VITE_DELPHI_SERVER_URL=http://localhost:8888`. O CORS da API já libera a porta
8080. O front antigo só finaliza a venda ao emitir NFC-e (ver `docs/decisoes.md`, item 1).

## Simulado

Emissor de NFC-e, impressora e balança são **simulados** (NFC-e em homologação, sem envio à SEFAZ;
impressões gravadas em `apps/api/var/impressoes/`). O que falta decidir está em
[`docs/decisoes-pendentes.md`](docs/decisoes-pendentes.md).
