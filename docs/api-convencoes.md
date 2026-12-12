# API — convenções e contratos entre módulos

Vale para todo código em `apps/api/src`. Leia junto com `arquitetura.md`, `decisoes.md`, `banco.md` e `contratos.md`.

## Camadas de um módulo

```
modules/<dominio>/
  <dominio>.module.ts      registra controller/providers; exporta o que outro módulo usa
  http/                    controllers: só HTTP — valida a entrada com o contrato do @easypdv/shared
                           (`validar(Esquema, req.body)`), chama o serviço e devolve o envelope da rota
  application/             serviços: regra de negócio e transação (`db.transaction(tx => ...)`)
  domain/                  funções puras (contas em centavos, máquinas de estado, validações) — sem I/O
  infrastructure/          repositórios (SQL à mão) e adaptadores (hardware, fiscal)
```

Regras:
- **Controller não tem SQL nem regra.** Serviço não conhece `Request` nem `Response`. Repositório não decide nada.
- **Entrada e saída.** Toda entrada passa pelo esquema de `@easypdv/shared` (`import { ... } from "@easypdv/shared"`). Toda saída tem o tipo `z.infer` da resposta da rota. O envelope e os textos são **os do legado**, rota a rota (`contratos.md`).
- **Erros de negócio** saem como `throw new ErroDoPdv(msg, status, corpo)`, em que `corpo` segue a família de envelope da rota. O filtro global (`common/filters/erro.filter.ts`) devolve o corpo como está. Não use `HttpException` para regra.
- **Status HTTP** conforme `decisoes.md` item 2. **401 só para token**: senha errada no login devolve 200 com `success:false`.
- **Dinheiro:** some e compare em **centavos inteiros** (`domain/`). Converta para reais só na borda (banco `numeric(14,2)` e JSON).
- **SQL:** sempre parametrizado (`$1`); nunca concatene entrada. O `search_path` é `pdv,public`, mas escreva `pdv.<tabela>` explícito. Para concorrência, use `select ... for update` ou `update ... returning`: o número do cupom vem de `cash_sessions.last_sale_number` (ver `banco.md`).
- **Terminal da requisição:** `codigoDoTerminal(sessao)` (`common/auth/terminal.ts`) devolve o CÓDIGO; traduza para o id em `pdv.terminals`. A sessão vem por `@Sessao()` (`common/auth/sessao.decorator.ts`). Rotas sem token levam `@Publico()`.
- **Injeção de dependência:** dependências no construtor. Nos providers do módulo, use `useFactory` quando o construtor recebe algo que não é classe.
- **Logs:** `Logger` do Nest. Nunca logue senha, token nem XML inteiro.

## Testes

- Vitest, com arquivos `*.test.ts` ao lado do código. **Não** use `@nestjs/testing`: instancie à mão, com `new Servico(new Repositorio(db))`.
- **Domínio:** testes puros, de cobertura alta (contas, troco, parcelas, estados).
- **Serviço e repositório:** contra o banco **`easypdv_test`** real, com `dbDeTeste()` e `sessaoDeTeste()` de `src/test/db-de-teste.ts`. Crie e recrie o banco com `npm run db:test -- --recriar` (em `apps/api`). Cada teste cria os próprios dados (abre o próprio caixa etc.) e não depende da ordem; use terminais e códigos que não colidam entre arquivos.
- **Controller:** teste que a entrada inválida dá 400 no envelope da rota e que o envelope de sucesso bate com o esquema de resposta do shared (`Esquema.parse(resposta)`).
- Antes de dizer que terminou: `npx tsc --noEmit` e `npx vitest run` verdes em `apps/api`, e a rota respondendo com a API de pé (`npm run start:dev`, curl com token de `POST /api/auth/login`).

## Donos dos módulos (onda B)

| Módulo | Dono | Rotas |
|---|---|---|
| `auth` | API-1 | `GET /auth/usuario/:codigo`, `POST /auth/login` |
| `liberacao` | API-1 | `/operador/ultimoacesso`, `/operador/pedirsenha`, `/operador/validarsenha` |
| `loja` | API-1 | `GET /loja/pdv` |
| `caixa` | API-1 | `GET /caixa/status`, `GET` e `POST /caixa/abertura` |
| `catalogo` | API-1 | produtos, comandas, formas de pagamento + preferências, bancos, contas da empresa, adquirentes, operadoras, planos, `/cbs/uf`, `/cidade`, motoboys, `GET /nfce/formapagto` |
| `cliente` | API-1 | `/cliente/*` |
| `hardware` | API-1 | `GET /balanca/peso` (porta `Balanca`, adaptador simulado) |
| `venda` | API-2 | `/venda/nova`, `/venda/aberta`, `/venda/item/add`, `PUT /venda/item`, `PUT /venda/desconto`, `/venda/estornar`, `/venda/cliente/atualizar`, `POST /venda/finalizar` |
| `pagamento` | API-2 | `GET /venda/formapagto`, `/venda/formapagto/{add,delete,edit,prazo,credito/verificar}` |
| `tef` | API-2 | `/venda/tef/*`, `POST /tef/eventos` |
| `nfce` | API-3 | `/nfce/{verificar,validar-ncm,validar-ncm-cadastro,corrigir-ncm,emitir,imprimir,cancelar}` (porta `EmissorFiscal`, adaptador simulado) |
| `impressao` | API-3 | `POST /impressao/cupom` (porta `Impressora`, adaptador simulado) |

`GET /status` já existe em `health/`. Cada dono só edita os arquivos dos **próprios** módulos e o próprio `<dominio>.module.ts`. O `app.module.ts` já importa todos os módulos.

## Contratos entre módulos

Os nomes e assinaturas abaixo foram combinados antes da implementação. Quem usa um contrato codifica contra ele; quem é dono o implementa exatamente assim. Se precisar mudar, registre a mudança neste arquivo.

### `LiberacaoModule` exporta `LiberacaoService` (dono API-1, usado por API-2)

```ts
// modules/liberacao/application/liberacao.service.ts
registrarUso(tx: Sql, p: {
  idLiberacao?: number | null;        // devolvido por /operador/validarsenha
  codigoOperacao: number;             // 26 crédito, 30 cancelar venda, 31 estornar item, 32 desconto (banco.md)
  sessao: SessaoDoOperador;
  cashSessionId?: number | null;      // id de pdv.cash_sessions
  saleId?: number | null;             // id de pdv.sales
}): Promise<{ authorizationId: number | null; releasedByOperatorId: number }>
```

- Com `idLiberacao`: confere que existe, que é da mesma operação e terminal e que não foi usada; marca como usada e devolve quem liberou.
- Sem `idLiberacao`: devolve o próprio operador da sessão como liberador e `authorizationId: null`, que é o comportamento do legado (`decisoes.md` item 8).
- **Precisões (API-1, na implementação; a assinatura não mudou):**
  - `releasedByOperatorId` é o **id interno** (`pdv.operators.id`), pronto para FK (`sales.cancel_released_by_operator_id` etc.). `authorizationId` é `pdv.release_authorizations.id`.
  - Também confere a venda: se a liberação já tem `sale_id` e ele difere de `p.saleId`, recusa. Se a operação exige dupla liberação, só aceita o id da **etapa 2** (ou de uma etapa 1 de quem tem `skip_double_release`). Ao usar a etapa 2, marca a etapa 1 junto.
  - Recusa = `ErroDoPdv` 404 (não existe) ou 409 (outra operação/terminal/venda, já usada, dupla incompleta), com corpo que serve a B', C e C' ao mesmo tempo: `{ success:false, statusCode, statuscode, msgErro, msgerro, erro }`. Pode relançar como está.
  - Construtor: `new LiberacaoService(db, liberacaoRepo, operadorRepo, terminalRepo)`. Nos testes use `LiberacaoService.criar(db)`. No Nest, importe `LiberacaoModule`.

### `SessaoDoOperador` carrega CÓDIGOS (API-1)

O `/auth/login` emite o token com `operatorId` = **código** do operador (`pdv.operators.code`), `terminalId` = código do terminal e `storeId` = **código** da loja (`pdv.stores.code`) — o BFF do web lê `sub`/`st` como `codigoOperador`/`codigoLoja`. Para gravar FK, traduza código → id (no seed, operador código 1 tem id 3).
`AuthModule` exporta `OperadorRepositorio` (`porCodigo`, `senhaConfere`…) e `LojaModule` exporta `TerminalRepositorio` (`porCodigo(code, sql?, travar?)`), se outro módulo precisar.

### `VendaModule` exporta `VendaService.finalizar` (dono API-2, usado por API-3)

```ts
// modules/venda/application/venda.service.ts
finalizar(tx: Sql, p: { sessao: SessaoDoOperador; cashSessionId: number; saleNumber: number })
  : Promise<{ saleId: number; status: "closed"; totalLiquidoCentavos: number; totalPagoCentavos: number; trocoCentavos: number; jaEstavaFechada: boolean }>
```

- Se os pagamentos não cobrem o total: `ErroDoPdv` com status 409.
- Se o desconto geral **não liberado** (op. 32) passou do teto do nível de quem o aplicou, sobre o bruto atual (ex.: R$ fixo e itens estornados/reduzidos depois): `ErroDoPdv` 409 pedindo para reaplicar o desconto. A venda não é alterada; o desconto não é cortado sozinho. Quem aplicou/liberou fica em `sales.adjustment_operator_id` / `adjustment_released_by_operator_id` (migração 0004).
- Se a venda já está fechada: devolve `jaEstavaFechada: true`, sem erro. É idempotente, para o `/nfce/emitir` poder chamar de novo.
- O `POST /venda/finalizar` do controller usa esse mesmo método.

Também exporta `VendaLeituraService.obterParaFiscal(tx: Sql, cashSessionId, saleNumber)`, com cabeçalho, itens não estornados (código, descrição, NCM, CFOP, unidade, quantidade, unitário, total, desconto rateado), pagamentos com o tPag de cada um, cliente e totais **em centavos**. O API-3 usa esse método para montar a NFC-e.

### `ImpressaoModule` exporta o token `IMPRESSORA` (dono API-3)

```ts
export const IMPRESSORA = Symbol("IMPRESSORA");
export interface Impressora { imprimir(p: { titulo: string; linhas: string[]; terminalCode: number }): Promise<void> }
```

O adaptador simulado grava em `apps/api/var/impressoes/<data>-<terminal>-<titulo>.txt` e escreve no log. O `/venda/tef/reimprimir-comprovante` (API-2) usa esse token: importe `ImpressaoModule`.

### `HardwareModule` exporta o token `BALANCA` (dono API-1)

```ts
export const BALANCA = Symbol("BALANCA");
export interface Balanca { lerPeso(): Promise<{ peso: number; unidade: "kg" }> }
```
