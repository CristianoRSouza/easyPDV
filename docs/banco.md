# Banco de dados — schema `pdv`

Schema criado do zero a partir dos contratos do legado (`docs/inventario/`). Postgres 16, contêiner
`easyfoodmanager-api-postgres`, porta 5433. Tudo do PDV fica no schema **`pdv`**. O schema `public`
pertence ao EasyFood (Sync do ERP e Manager): desde a migração 0005 o PDV **lê** dele os produtos, os
dados fiscais, as unidades e o emitente — só pelas views `pdv.catalog_products` e `pdv.store_profile`
(seção "Leitura de `public`" e `decisoes.md` item 12) — e **nunca escreve** nele. Também usa a extensão
`pgcrypto`, que o Postgres instala no `public`. O `pg_trgm` é instalado **dentro** de `pdv`.

| Arquivo | Conteúdo |
|---|---|
| `apps/api/db/migrations/0001_base.sql` | extensões, `pdv.set_updated_at()`, `pdv.attach_updated_at_triggers()`, tabelas de referência |
| `apps/api/db/migrations/0002_registrations.sql` | cadastros (loja, terminal, operador, produto, cliente, cartão, formas de pagamento…) |
| `apps/api/db/migrations/0003_operations.sql` | caixa, venda, pagamentos, TEF, liberação, comanda, NFC-e |
| `apps/api/db/migrations/0004_sales_adjustment_release.sql` | quem aplicou/liberou o ajuste geral da venda |
| `apps/api/db/migrations/0005_public_catalog.sql` | views `catalog_products`/`store_profile` sobre `public`, `product_pos_settings`, snapshot sem FK em `sale_items`/`tab_items` |
| `apps/api/db/seeds/0001_reference.sql` | UFs, cidades, NCMs, unidades, bancos, tPag, níveis de acesso, operações protegidas |
| `apps/api/db/seeds/0002_demo.sql` | lanchonete de demonstração (loja, terminais, operadores, produtos, clientes, comandas…) |
| `apps/api/db/seeds/0003_demo_second_releaser.sql` | segundo liberador da demo |
| `apps/api/db/seeds/0004_demo_tabs_public_catalog.sql` | itens das comandas de demo refeitos com produtos de `public` (101..124) |
| `apps/api/db/test-support/public-stub.sql` | **só banco de teste:** DDL das tabelas de `public`/`ecb_sync` que o PDV lê (tirado do dev com `pg_dump -s`) |
| `apps/api/db/test-support/public-test-data.sql` | **só banco de teste:** unidades, produtos (101..124, 1001..7003, 39001..39006) e emitente em `public` |
| `apps/api/scripts/migrate.mjs` | executor: um arquivo por transação, checksum em `pdv.schema_migrations` |
| `apps/api/scripts/criar-banco-de-teste.mjs` | cria `easypdv_test`; aplica o stub de `public`, as migrações, os dados de teste em `public` e os seeds |

## Comandos

```
cd apps/api
npm run db:migrate              # aplica as migrações pendentes (DATABASE_URL do .env)
npm run db:seed                 # migrações + seeds
npm run db:test                 # cria o database easypdv_test (se faltar) e aplica migrações + seeds nele
npm run db:test -- --recriar    # apaga o schema pdv e o stub de public do banco de teste e refaz tudo do zero
```

- **Banco de teste:** `TEST_DATABASE_URL`, com padrão `postgres://easyfood-user:easyfood@localhost:5433/easypdv_test`.
  O script conecta no database `postgres` do mesmo servidor e roda `create database` (o `easyfood-user` tem
  `CREATEDB`). Por segurança, recusa nomes de banco sem "test". Se um dia o usuário perder o privilégio:
  `docker exec easyfoodmanager-api-postgres psql -U easyfood-user -d postgres -c "create database easypdv_test"`,
  e depois `npm run db:test`.
- **Zerar o banco de desenvolvimento:**
  `docker exec easyfoodmanager-api-postgres psql -U easyfood-user -d easyfood -c "drop schema pdv cascade"` e depois `npm run db:seed`.
- **Arquivo aplicado não se edita.** O checksum barra a alteração; a correção vai num arquivo novo.
- **Gatilho de `updated_at`:** toda migração que criar tabela com `updated_at` termina com
  `select pdv.attach_updated_at_triggers();`.

## Credenciais do seed

| Operador (código) | Nome | Senha | Nível | Observação |
|---|---|---|---|---|
| 1 | MARIA OLIVEIRA | `1234` | OPERADOR (1) | |
| 2 | JOAO PEREIRA | `4321` | OPERADOR (1) | |
| 5 | CARLOS MENDES | `9999` | SUPERVISOR (5) | libera a operação 26 (crédito) e as demais |
| 9 | PEDRO INATIVO | `0000` | OPERADOR (1) | `is_active = false`, para testar o 403 "Usuário inativo" |

Verificação da senha: `select ... from pdv.operators where code = $1 and password_hash = crypt($2, password_hash)`.

Outros dados úteis para teste:

| Item | Valor |
|---|---|
| Loja | âncora `pdv.stores` código 1 (os dados exibidos e da NFC-e são do emitente ativo de `public`, ver "Emitente") |
| Terminais | 7 `CAIXA 01` (série 1), 8 `CAIXA 02` (série 2), 9 `BALCAO DELIVERY` (série 3). O 7 existe porque o front legado manda terminal 7 fixo na liberação (decisoes.md item 6). Use `DEFAULT_TERMINAL_ID=7`. |
| Certificado | simulado, válido até 2027-12-31 (para testar o 403, faça `update pdv.store_certificates set valid_until = current_date - 1`) |
| TEF | `tef_settings` da loja: token `SIMULADO-TOKEN-ADITUM-0001`, activation `SIMULADO-ACTIVATION-0001` |
| Consumidor | `9-9999` CONSUMIDOR (`is_final_consumer`) |
| Clientes | `1-0001` José (limite 500, 1 conta de cheque, CPF 123.456.789-09, tel. 11987654321); `1-0002` Ana (limite 1000, 2 endereços, 2 contas de cheque); `1-0003` Marcos (mesmo fixo 1133334444 da Ana, para o caso ">1 cliente por telefone"); `1-0004` crédito **bloqueado**; `1-0005` **negativado**; `1-0006` sem limite (Campinas); `2-0001` Padaria Bom Pão (CNPJ, limite 3000); `2-0002` inativo |
| Produtos (dev) | vêm de `public` (24, códigos 101..124): 22 na grade; 121/122 sem `product_fiscal` (CFOP 5102, NCM vazio → `/nfce/validar-ncm` acusa); 123/124 inativos; 113 Chopp em LT (fracionável). Os 45 do seed 0002 ficaram em `pdv.products` (obsoleta). |
| Produtos (teste) | `public-test-data.sql`: os 24 do dev + o catálogo antigo 1001..7003 (4007 NCM extinto, 7001 sem NCM, 7002 escondido via `pdv.product_pos_settings`, 7003 inativo, 3004/3005 por KG) + 39001..39006 do módulo NFC-e. Use 22029000 para testar `/nfce/validar-ncm-cadastro` (`ativo:false`). |
| Emitente | dev: `LANCHONETE BOM SABOR LTDA`, CNPJ 12.345.678/0001-95 (emitente ativo de `public.nfce_issuer_config`). Teste: `LANCHONETE SABOR DA ESQUINA LTDA`, CNPJ 11.222.333/0001-81, + um emitente inativo. |
| Comandas | seed 0004, itens de `public`: abertas 10 (mesa 4, R$ 95,30), 15 (mesa 7, R$ 60,60) e 22 (balcão, R$ 38,50, com 1 item cancelado). A 08 está fechada. |
| Motoboys | 1 RODRIGO, 2 FELIPE e 3 LUCAS (inativo) |

O seed **não** abre caixa nem cria venda, porque "caixa aberto" depende do dia. Cada teste abre o seu.

## Tabelas

| Tabela | Uma linha |
|---|---|
| `schema_migrations` | controle do executor (arquivo, checksum, quando) |
| `states` | UFs (PK = código IBGE) |
| `cities` | municípios (PK = IBGE de 7 dígitos), nome em maiúsculas sem acento |
| `ncm_codes` | tabela fiscal de NCM com vigência |
| `units` | **obsoleta (0005)** — unidades vêm de `public.units` |
| `banks` | bancos FEBRABAN (PK = código de 3 dígitos) |
| `nfce_payment_types` | tPag da NFC-e (PK = código de 2 dígitos) |
| `access_levels` | níveis de acesso com hierarquia (`rank`) e teto de desconto |
| `protected_operations` | operações que pedem senha (26 = liberação de crédito) e dupla liberação |
| `stores` | âncora da loja (FKs). Dados cadastrais obsoletos desde a 0005: valem os de `store_profile` |
| `store_certificates` | certificado digital (vencimento → 403 no `/nfce/verificar`) |
| `terminals` | PDVs físicos e série da NFC-e de cada um |
| `tef_settings` | credenciais do agente TEF por loja ou terminal (segredo) |
| `nfce_number_sequences` | último número da NFC-e por loja, modelo e série |
| `operators` | operadores/vendedores/supervisores com senha bcrypt |
| `delivery_drivers` | motoboys |
| `products` | **obsoleta (0005)** — produtos antigos; o catálogo vem de `public` |
| `product_images` | **obsoleta (0005)** — a foto é `public.products.image_url` |
| `product_pos_settings` | ajuste do PDV por produto de `public` (`hide_on_pos`, `is_service`), sem FK |
| `customers` | clientes, crédito e descontos |
| `customer_phones` | telefones do cliente (fone1..3) |
| `customer_addresses` | endereços do cliente (delivery) |
| `customer_bank_accounts` | contas de cheque do cliente |
| `company_bank_accounts` | contas da empresa |
| `card_acquirers` | adquirentes |
| `card_brands` | bandeiras por adquirente |
| `card_plans` | plano DCP por bandeira e nº de parcelas |
| `payment_methods` | formas de pagamento (inclui as virtuais -1/-2) |
| `payment_method_preferences` | favorito, escondido e ordem por terminal/operador |
| `cash_sessions` | sessão de caixa (`id` = `n_controlecaixa`) |
| `cash_movements` | suprimento inicial, suprimento e sangria |
| `release_authorizations` | log de toda liberação por senha (`id` = `id_liberacao`) |
| `sales` | venda/cupom (`(cash_session_id, number)` = `(n_controlecaixa, n_codigocupom)`), totais e cancelamento |
| `sale_items` | itens da venda (snapshot do produto de `public` + `product_public_id` sem FK; estorno lógico) |
| `sale_payments` | lançamento de pagamento (`line_number` = `N_ItemFormaPagto` = `ItemParcela`) |
| `payment_installments` | parcelas a receber de cada lançamento |
| `sale_payment_cards` | dados de cartão do lançamento (POS ou TEF) |
| `sale_payment_checks` | dados de cheque do lançamento |
| `sale_deliveries` | entrega do delivery (lançamento 17/103) |
| `tef_transactions` | autorizações TEF; idempotência `unique (terminal_id, nsu)` |
| `tef_events` | auditoria de eventos TEF (administrativo, reimpressão, pinpad) |
| `tabs` | comandas |
| `tab_items` | itens (movimentos) da comanda (snapshot + `product_public_id` sem FK) |
| `nfce_documents` | NFC-e: chave, número, série, status, protocolo, XML, `is_simulated`, cancelamento |

## Diagrama de relações

```mermaid
erDiagram
  states ||--o{ cities : ""
  cities ||--o{ stores : ""
  cities ||--o{ customer_addresses : ""
  stores ||--o{ terminals : ""
  stores ||--o{ store_certificates : ""
  stores ||--o{ tef_settings : ""
  terminals |o--o{ tef_settings : ""
  stores ||--o{ nfce_number_sequences : ""
  stores ||--o{ company_bank_accounts : ""
  banks ||--o{ company_bank_accounts : ""
  banks ||--o{ customer_bank_accounts : ""
  access_levels ||--o{ operators : ""
  access_levels ||--o{ protected_operations : ""
  units ||--o{ products : ""
  products ||--o| product_images : ""
  customers ||--o{ customer_phones : ""
  customers ||--o{ customer_addresses : ""
  customers ||--o{ customer_bank_accounts : ""
  card_acquirers ||--o{ card_brands : ""
  card_brands ||--o{ card_plans : ""
  company_bank_accounts |o--o{ card_plans : ""
  nfce_payment_types |o--o{ payment_methods : ""
  payment_methods |o--o{ payment_methods : "virtual -1/-2 grava como 6"
  payment_methods ||--o{ payment_method_preferences : ""
  terminals |o--o{ payment_method_preferences : ""
  operators |o--o{ payment_method_preferences : ""
  terminals ||--o{ cash_sessions : ""
  operators ||--o{ cash_sessions : ""
  cash_sessions ||--o{ cash_movements : ""
  cash_sessions ||--o{ sales : ""
  operators ||--o{ sales : "operador/vendedor"
  customers ||--o{ sales : ""
  sales ||--o{ sale_items : ""
  products ||--o{ sale_items : ""
  sales ||--o{ sale_payments : ""
  payment_methods ||--o{ sale_payments : ""
  company_bank_accounts |o--o{ sale_payments : ""
  release_authorizations |o--o{ sale_payments : ""
  sale_payments ||--|{ payment_installments : ""
  sale_payments ||--o| sale_payment_cards : ""
  sale_payments ||--o| sale_payment_checks : ""
  sale_payments ||--o| sale_deliveries : ""
  customer_bank_accounts |o--o{ sale_payment_checks : ""
  customer_addresses ||--o{ sale_deliveries : ""
  delivery_drivers |o--o{ sale_deliveries : ""
  card_acquirers |o--o{ sale_payment_cards : ""
  card_brands |o--o{ sale_payment_cards : ""
  card_plans |o--o{ sale_payment_cards : ""
  terminals ||--o{ tef_transactions : ""
  sales |o--o{ tef_transactions : ""
  sale_payments |o--o{ tef_transactions : ""
  tef_transactions |o--o{ tef_events : ""
  protected_operations ||--o{ release_authorizations : ""
  release_authorizations |o--o| release_authorizations : "etapa 2 -> etapa 1"
  sales |o--o{ release_authorizations : ""
  stores ||--o{ tabs : ""
  tabs ||--o{ tab_items : ""
  products ||--o{ tab_items : ""
  sales |o--o{ tabs : ""
  sales ||--o{ nfce_documents : ""
  terminals ||--o{ nfce_documents : ""
```

## Escolhas de modelagem (e por quê)

1. **Chave interna × código do legado.** Toda tabela tem `id bigint generated always as identity`, e as FKs
   apontam para o `id`. Onde o front manda um código de volta, existe uma coluna `code` única e estável:
   operador, loja, terminal, produto, unidade, forma de pagamento, conta da empresa, motoboy, nível de
   acesso, operação protegida e bandeira (esta, por adquirente). Em cliente e adquirente o `code` é texto
   (`"9-9999"`, `str_id`). A API traduz código ↔ id na borda. Assim, renumerar ou importar dados não mexe
   nas FKs, e os códigos que o front usa continuam inteiros e estáveis.
   Exceções com chave natural, porque o código já é universal: `states` (IBGE), `cities` (IBGE),
   `ncm_codes`, `banks` (FEBRABAN) e `nfce_payment_types` (tPag).
2. **`n_controlecaixa` = `cash_sessions.id`**, um inteiro global como no Firebird. **`n_codigocupom` =
   `sales.number`**, sequencial **por sessão**, com `unique (cash_session_id, number)`. O próximo número
   sai de `update pdv.cash_sessions set last_sale_number = last_sale_number + 1 ... returning`. A linha
   fica travada, o que elimina a corrida do `MAX+1` do legado.
3. **Uma sessão aberta por terminal** (índice único parcial `where status = 'open'`). O legado só
   considerava aberto o caixa de **hoje** e deixava abrir outro por cima do de ontem. Na V2, a API marca a
   sessão esquecida como `expired` (com `closed_at`) antes de abrir a nova. `business_date` é calculado em
   `America/Sao_Paulo`.
4. **Uma venda aberta por sessão** (índice único parcial). O inventário diz que o front bloqueia "Nova
   Venda" com venda aberta e que o servidor "deveria garantir". Além disso, `/venda/aberta` recebe só o
   `N_ControleCaixa`, ou seja, existe **a** venda aberta do caixa.
5. **Estados como texto em inglês com CHECK**, em vez de enum. É mais fácil de evoluir numa migração
   nova (`alter ... drop/add constraint`). As flags `"S"/"N"` do legado viram `boolean`, e as letras
   viram palavras: `credit_status` L/N/B/I → `released/negative/blocked/inactive`; `person_type` F/J →
   `individual/company`; `str_tipo_desconto` %/R$ → `adjustment_type` `percent/amount`; `tipo_impressao`
   → `print_mode` `full/summary/email/none`. A tradução fica na API.
6. **Formas virtuais -1/-2.** São linhas reais de `payment_methods` (`is_virtual`, com o check
   `is_virtual = (code < 0)`) que apontam para a forma **6 CARTÃO** via `records_as_method_id`. O
   lançamento é gravado com a forma 6, e o modo (`pos`/`tef`) vai em `sale_payment_cards.entry_mode`.
   Motivo: o front reconhece cartão na exclusão por `codigoFormaPagto === 6` ou pelo texto "cartão"
   (`CheckoutScreen.tsx:1255`). A forma 6 tem `show_on_pos = false` e não aparece no `/formapagto/pdv`.
   Os 601/602 do front são aceitos pela API e normalizados para -1/-2 (decisoes.md item 11).
7. **`kind` na forma de pagamento** (`cash`, `pix`, `check`, `card_tef`…). A API decide o fluxo pelo
   `kind` e não por número mágico. Os códigos (1, 2, 3, 4, 7, 17, 103, 104) e as descrições
   **DINHEIRO** e **PIX** foram mantidos, porque o front compara por eles.
8. **Lançamento → parcelas.** Todo lançamento tem ao menos uma linha em `payment_installments`; formas à
   vista nascem `paid`. Assim, o `GET /venda/formapagto` (uma linha por parcela) é um join simples, e o
   crédito em uso do cliente é a soma das parcelas `open`. `ItemParcela` = `sale_payments.line_number`
   (agrupa as parcelas, decisoes.md item 11). `StrParcela` é derivado de `installment_number`/total.
   **Excluir lançamento = apagar a linha**, e as parcelas e os detalhes vão junto por cascata (é o que
   `/venda/formapagto/delete` faz). A transação TEF continua existindo (`on delete set null`).
9. **Detalhes 1:1 do lançamento em tabelas próprias** (`sale_payment_cards`, `sale_payment_checks`,
   `sale_deliveries`), em vez de um monte de colunas nulas em `sale_payments`.
10. **TEF.** `unique (terminal_id, nsu)` dá a idempotência. O NSU é gravado **sem zeros à esquerda**,
    porque o legado ora aplica `padStart(9)`, ora não; a API normaliza. O `payload` jsonb guarda o JSON
    inteiro do agente, com os comprovantes. A autorização é gravada **antes** de virar pagamento; o índice
    `tef_transactions_unlinked_idx` acha aprovadas sem pagamento para a reconciliação. O
    `transaction_type` usa um vocabulário único, ao qual a API mapeia as duas grafias do legado.
11. **Totais da venda em colunas** (`gross_total`, `net_total`, `freight_total`, `paid_total`…),
    mantidos pela API a cada operação. Quase toda rota devolve o bloco `TotaisVenda`, e recalcular por
    agregação a cada chamada custa mais e abre espaço para divergência. A fonte de verdade continua sendo
    os itens e pagamentos; os totais são cache coerente na mesma transação.
12. **Snapshot no item** (`product_code`, `product_catalog_code`, `description`, `unit_symbol`, `ncm`,
    `cfop`, `cest`, `tax_origin`, `is_service`, `is_fractional`, + `product_public_id` sem FK): a venda não
    muda se o cadastro mudar, e o Sync pode apagar/recriar o produto em `public`. Desde a 0005
    `/nfce/corrigir-ncm` corrige **só** o item; o cadastro se corrige no ERP.
13. **Estorno de item é lógico** (`is_voided`). A quantidade continua > 0: o front manda quantidade 0 com
    estorno "S", mas a linha guarda o que foi vendido.
14. **NFC-e.** Há uma linha por tentativa; as rejeitadas ficam como histórico. No máximo uma
    `pending`/`authorized` por venda (índice parcial), o que impede o reenvio após o timeout de 60 s do
    front de duplicar a nota. A numeração vem de `nfce_number_sequences` por (loja, modelo, série), e a
    série vem do terminal. `is_simulated` marca o emissor simulado. Não há `nfce_items` nem
    `nfce_payments`: a venda fechada é imutável, e o XML congela o que foi enviado.
15. **Senhas.** Uma coluna, `password_hash` (bcrypt via pgcrypto, `gen_salt('bf', 10)`), com o check
    `like '$2%'`. O legado usa a mesma senha (`UPPER(MD5)`) no login e na liberação, por isso não há uma
    coluna separada para a senha de liberação. Não existe caminho MD5, porque não há dado legado a migrar.
16. **Comanda.** Mesa e nome do cliente ficam em `tabs`, e não no movimento. O `GROUP BY` do legado por
    mesa/cliente duplicava comandas. Há no máximo uma comanda aberta com o mesmo número por loja.
17. **Exclusivos e únicos de negócio:** uma loja `is_local`, um certificado ativo por loja, uma adquirente
    padrão, um consumidor final, um endereço padrão por cliente, uma configuração TEF por
    (loja, terminal) (`unique nulls not distinct`), uma preferência por (terminal, operador, forma).
18. **Índices.** Produto: código de barras único (entre os não excluídos), trigram no nome e listagem do
    PDV. Cliente: documento, trigram em razão social e fantasia. Telefone: em `customer_phones` e
    `customer_addresses`. Venda: por sessão (via unique), por cliente e por data. Parcelas `open`. TEF:
    por venda e "aprovadas sem pagamento".

## Ambiguidades do inventário resolvidas aqui

| Ambiguidade | Resolução |
|---|---|
| Com que forma o pagamento de cartão POS/TEF é gravado (-1/-2, 601/602 ou 6)? | Com a **6 CARTÃO** (`records_as_method_id`); POS/TEF fica em `sale_payment_cards.entry_mode`. O front testa `=== 6` ou "cartão" na exclusão. |
| Caixa de ontem não fechado × "uma sessão aberta por terminal" | Novo status `expired`: a API encerra a sessão antiga ao abrir a nova. |
| `n_codigocupom` sem trava (`MAX+1`) | `cash_sessions.last_sale_number` com `UPDATE ... RETURNING`. |
| `ItemParcela`: chave de grupo ou número da parcela? | Grupo = `sale_payments.line_number` (decisoes.md item 11). O número da parcela é `installment_number`. |
| NSU com e sem padding | Gravado sem zeros à esquerda; a API normaliza com `ltrim(nsu, '0')`. |
| `tef_tipo_transacao` com dois vocabulários | Coluna com 4 valores em inglês + `installments`. |
| Motoboy = funcionário? | Tabela própria `delivery_drivers` (o PDV não tem cadastro de funcionários). |
| Onde mora a mesa da comanda | Em `tabs.table_number` (no legado, no movimento). |
| Códigos de operação protegida além do 26 | 30 (cancelamento de venda, dupla liberação), 31 (estorno de item) e 32 (desconto acima do teto), **criados na V2**, para as rotas protegidas da decisão 8. |
| Teto de desconto | `access_levels.max_discount_percent` (operador 5%, supervisor 30%, gerente sem teto). Regra nova, a confirmar com o negócio. |
| Escopo das preferências (o front manda terminal/operador 0) | Por terminal da sessão; `operator_id` nulo = vale para todos os operadores do terminal. |
| Cidade casada por nome no front | Nomes em MAIÚSCULAS sem acento, só em `cities`; loja, cliente e NFC-e guardam o código IBGE. |
| Taxa de entrega soma no total | `sales.freight_total`, mantido junto com o lançamento de delivery; apagar o lançamento apaga a entrega e o frete. |
| `fp_cupom_especial` sempre 0 | `nfce_documents.special_coupon_payment_type` nulo; o tPag real de cada lançamento fica em `sale_payments.nfce_payment_type_code`. |
| Tabela de preço, baixa de estoque, ECF, orçamento | Só `price_table` (`'1'`) e `operation_type` migraram. Estoque, ECF e orçamento (sempre 0 no PDV) ficaram fora do escopo. |

## Leitura de `public` (migração 0005)

O PDV lê o cadastro do ecossistema EasyFood e **nunca grava** em `public`. Só duas views citam colunas
de `public`; é nelas que se ajusta a diferença entre o banco dev e a loja real (levantamento §2.1: na
loja o código pode estar em `products.legacy_id` e a unidade em `products.unit_code`).

| View | Fonte | Colunas (vocabulário da API) |
|---|---|---|
| `pdv.catalog_products` | `public.products` + `product_fiscal` (1:1, opcional) + `units` + `pdv.product_pos_settings` | `public_id` (uuid), `code` ← `legacy_code`, `name` ← `description`, `price` ← `sale_price`, `barcode`, `unit_code`/`unit_symbol` ← `units.legacy_code`/`short_description`, `is_fractional`/`is_weighable` ← `units.is_fractional`, `ncm`, `cest`, `cfop` (5102 se nulo/inválido), `tax_origin` ← `icms_origin`, `is_service`, `is_active`, `show_on_pos` = ativo e não escondido, `image_url`, `has_fiscal`. Um registro por `code` (duplicado: o ativo mais recente). |
| `pdv.store_profile` | emitente ativo de `public.nfce_issuer_config` (o mais recente) + `ecb_sync.site_identity` + `pdv.cities`/`pdv.states` | `legal_name`, `trade_name`, `tax_id` (CNPJ só dígitos), `state_registration`, `crt` ← `tax_regime_code`, endereço, `city_code`/`city_name` (nome de `pdv.cities`, maiúsculo sem acento), `state_abbreviation`/`state_code` (cUF), `zip_code`, `phone`, `nfce_environment` (1 → production, senão homologation), `nfce_series`, `company_id`/`store_id` (tenant). Sem linha = sem emitente ativo. |

`pdv.product_pos_settings (product_id uuid PK, hide_on_pos, is_service)` guarda o que `public` não tem.
Não tem FK para `public` (o Sync apaga/recria produtos). Sem linha = visível na grade, mercadoria.

**Banco de teste.** O `easypdv_test` não tem o `public` do EasyFood. O `npm run db:test` aplica, nesta
ordem: `db/test-support/public-stub.sql` (só se `public.products` faltar), as migrações,
`db/test-support/public-test-data.sql` e os seeds. Os dois arquivos abortam se o banco não tiver
"test" no nome. No dev e na loja, as migrações rodam direto (as tabelas de `public` já existem).

## Rastreabilidade: rota → tabelas

L = lê, G = grava. Rotas relativas a `/api`.

| # | Rota | Lê | Grava |
|---|---|---|---|
| 1 | GET `/status` | — | — |
| 2 | GET `/balanca/peso` | — (porta `Balanca`) | — |
| 3 | GET `/auth/usuario/:codigo` | `operators` (code, name, photo, is_active) | — |
| 4 | POST `/auth/login` | `operators` (password_hash via `crypt`), `terminals` | `operators.last_access_at` |
| 5 | GET `/loja/pdv` | `terminals` → `stores` (código), `store_profile` (razão social, CNPJ, cidade/UF/CEP) | — |
| 6 | GET `/caixa/status` | `cash_sessions` (terminal, status open, business_date = hoje) | — |
| 7 | GET `/caixa/abertura` | `terminals`, `cash_sessions` (último fechado: `closing_amount` → saldoAnterior; próximo id) | — |
| 8 | POST `/caixa/abertura` | `cash_sessions`, `operators` | `cash_sessions` (e `expired` na esquecida), `cash_movements` (opening_float) |
| 9 | GET `/produtos/pdv` | `catalog_products` (→ `public.products`, `product_fiscal`, `units`; `product_pos_settings`) | — |
| 10 | GET `/comandas/pdv` | `tabs`, `tab_items` | — |
| 11 | POST `/venda/nova` | `cash_sessions`, `customers` (consumidor), `operators` | `cash_sessions.last_sale_number`, `sales` |
| 12 | POST `/venda/aberta` | `sales`, `operators`, `customers`, `sale_items` | — |
| 13 | POST `/venda/item/add` | `sales`, `catalog_products`, `customers` (desconto) | `sale_items` (snapshot), totais de `sales` |
| 14 | PUT `/venda/item` | `sale_items`, `sales` | `sale_items` (quantity ou is_voided), totais de `sales` |
| 15 | PUT `/venda/desconto` | `sales`, `sale_items`, `access_levels` (teto) | `sales.adjustment_*`, rateio em `sale_items`, totais; `release_authorizations.used_at` |
| 16 | POST `/venda/estornar` | `sales`, `sale_payments`, `tef_transactions`, `nfce_documents` | `sales` (cancelled, cancel_*); `release_authorizations.used_at` |
| 17 | POST `/venda/cliente/atualizar` | `sales`, `customers`, `sale_payments` (bloqueio) | `sales.customer_id` |
| 18 | GET `/venda/formapagto` | `sale_payments`, `payment_installments`, `payment_methods`, `company_bank_accounts`, `banks`, `sale_payment_cards` (+ acquirer/brand/plan), `sale_payment_checks`, `customers`, `sale_deliveries`, `customer_addresses`, `cities`, `states`, `delivery_drivers`, `tef_transactions` (TefVinculado) | — |
| 19 | POST `/venda/formapagto/add` | `payment_methods`, `sales`, `customers`, `company_bank_accounts`, `card_*`, `customer_bank_accounts`, `delivery_drivers`, `release_authorizations` | `sale_payments`, `payment_installments`, `sale_payment_cards` / `sale_payment_checks` (+ `customer_bank_accounts` INSERT/UPDATE) / `sale_deliveries` (+ `customers`, `customer_phones`, `customer_addresses`; `sales.customer_id`, `freight_total`), `sales.paid_total` / `change_total` |
| 20 | POST `/venda/formapagto/delete` | `sale_payments`, `sale_payment_cards`, `tef_transactions` | apaga `sale_payments` (cascata); totais/frete de `sales` |
| 21 | POST `/venda/formapagto/edit` | `sale_payments`, `payment_installments` | `payment_installments` (amount, due_date, term_days, document_number), `sale_payments.company_bank_account_id`, `amount`, `sales.paid_total` |
| 22 | POST `/venda/formapagto/prazo` | `payment_methods` (default_term_days, default_installments, locks_installments), `customers` (default_term_days) | — |
| 23 | POST `/venda/formapagto/credito/verificar` | `customers` (credit_limit, credit_status), `payment_installments` open das vendas do cliente, `payment_methods` | — |
| 24 | POST `/formapagto/pdv` | `payment_methods`, `payment_method_preferences` | — |
| 25 | POST `/preferencias/formapagto` | `payment_methods` | `payment_method_preferences` (upsert) |
| 26 | POST `/preferencias/formapagto/restaurar-padrao` | — | apaga `payment_method_preferences` do escopo |
| 27 | GET `/nfce/formapagto` | `nfce_payment_types` | — |
| 28 | GET `/bancos` | `banks` | — |
| 29 | GET `/contas_bancarias` | `company_bank_accounts`, `banks` | — |
| 30 | GET `/adquirentecartao` | `card_acquirers` | — |
| 31 | GET `/operadoracartao` | `card_brands`, `card_acquirers` | — |
| 32 | GET `/planocartao` | `card_plans`, `card_brands`, `card_acquirers`, `company_bank_accounts` | — |
| 33 | GET `/cliente/documento` | `customers`, `customer_addresses` (padrão), `cities`, `states` | — |
| 34 | GET `/cliente/telefone` | `customer_phones`, `customer_addresses`, `customers`, `cities`, `states` | — |
| 35 | POST `/cliente/consultar` | `customers`, `customer_phones`, `customer_addresses`, `cities`, `states` | — |
| 36 | GET `/cliente/contasbancarias` | `customer_bank_accounts`, `banks`, `customers` | — |
| 37 | POST `/cliente/contabancaria/delete` | `customer_bank_accounts` | `customer_bank_accounts.deleted_at` |
| 38 | GET `/cbs/uf` | `states` | — |
| 39 | GET `/cidade` | `cities`, `states` | — |
| 40 | GET `/motoboy/lista` | `delivery_drivers` (ativos) | — |
| 41 | POST `/operador/ultimoacesso` | `operators` (last_access_at), `access_levels` | — |
| 42 | POST `/operador/pedirsenha` | `protected_operations`, `access_levels`, `operators` (rank >= exigido, ativos) | — |
| 43 | POST `/operador/validarsenha` | `operators` (`crypt`), `protected_operations`, `release_authorizations` (etapa 1) | `release_authorizations` (devolve `id_liberacao`) |
| 44 | POST `/nfce/verificar` | `sales`, `nfce_documents`, `store_certificates` | — |
| 45 | POST `/nfce/validar-ncm` | `sale_items`, `ncm_codes` | — |
| 46 | POST `/nfce/validar-ncm-cadastro` | `ncm_codes` | — |
| 47 | POST `/nfce/corrigir-ncm` | `ncm_codes`, `sales`, `sale_items`, `nfce_documents` | só `sale_items.ncm` |
| 48 | POST `/nfce/emitir` | `sales`, `sale_items`, `sale_payments`, `payment_methods`, `store_profile` (emitente), `terminals`, `store_certificates`, `customers`, `cities` | finaliza `sales` (closed) se aberta e paga; `nfce_number_sequences`; `nfce_documents` |
| 49 | POST `/nfce/imprimir` | `nfce_documents`, `sales`, `sale_items`, `sale_payments` | `nfce_documents.print_mode` (porta `Impressora`) |
| 50 | POST `/nfce/cancelar` | `nfce_documents` | `nfce_documents` (cancelled, cancel_*) |
| 51 | POST `/venda/tef/ativar-pinpad` | `tef_settings`, `stores`, `terminals`, `store_profile` (CNPJ) | `tef_events` (pinpad_activation) |
| 52 | POST `/venda/tef/finalizar-transacao` | `tef_transactions` (idempotência), `sales`, `payment_methods`, `card_acquirers` | `tef_transactions` → `sale_payments`, `payment_installments`, `sale_payment_cards`; `tef_transactions.sale_payment_id`; totais de `sales` |
| 53 | POST `/venda/tef/cancelar-transacao` | `tef_transactions` | `tef_transactions` (cancelled, cancel_payload), `tef_events` |
| 54 | POST `/venda/tef/reimprimir-comprovante` | `tef_transactions` (payload) | `tef_events` (reprint) |
| 55 | POST `/impressao/cupom` | — (não usada) | — |
| V2 | POST `/venda/finalizar` | `sales`, `sale_payments` | `sales` (closed, closed_at) |
| V2 | POST `/tef/eventos` | `tef_transactions` | `tef_events` (confirmation/cancellation/reversal) e status de `tef_transactions` |

## Rastreabilidade: entidade Firebird → tabela nova

| Firebird (legado) | Postgres (`pdv`) |
|---|---|
| `TBL_OPERADOR` (N_CODIGOOPERADOR, STR_NOMEOPERADOR, STR_SENHA, STR_FOTO, STR_ATIVO) | `operators` (code, name, password_hash, photo, is_active) |
| nível de acesso (inferido) | `access_levels` |
| operações protegidas / regras de liberação (inferido) | `protected_operations`, `release_authorizations` |
| `TBL_LOJA` (N_CODIGOLOJA, STR_RAZAOSOCIAL, STR_CNPJ, STR_LOJALOCAL) | `stores` (code, legal_name, tax_id, is_local) |
| certificado (inferido) | `store_certificates` |
| config TEF Aditum (inferido) | `tef_settings` |
| `TBL_CADASTROTERMINAL` (N_CODIGOTERMINAL, STR_DESCRICAO) | `terminals` (code, name) |
| `TBL_CONTROLECAIXA` (N_CONTROLECAIXA, STR_TIPOCONTROLE, N_CODIGOTERMINAL, N_CODIGOOPERADOR, D_ABERTURA, D_FECHAMENTO, N_SUPERVISORFECHAMENTO) | `cash_sessions` (id, kind, terminal_id, operator_id, business_date/opened_at, closed_at, closed_by_supervisor_id) |
| suprimento/sangria (inferido) | `cash_movements` |
| `TBL_VENDACUPOM` (N_CODIGOCUPOM, N_CONTROLECAIXA, D_DATA, N_CODIGOOPERADOR, N_CODIGOVENDEDOR, STR_CODIGOCLIENTE, STR_ESTORNADO, STR_SENDO_ALTERADO, N_OPERACAO, STR_TABELA, N_DESC_ACRE_*, N_TOTAL_*, N_TOTAL_FRETE, N_TROCO…) | `sales` |
| itens do cupom (inferido) | `sale_items` |
| formas de pagamento do cupom / a receber (inferido) | `sale_payments`, `payment_installments`, `sale_payment_cards`, `sale_payment_checks`, `sale_deliveries` |
| `TBL_PRODUTO` (N_CODIGOPRODUTO, STR_CODIGOPRODUTO, STR_DESCRICAO, N_PRECOVENDA, N_CODIGOUNIDADE, STR_EXCLUIDO, STR_MOSTRAR_NO_PDV) | desde a 0005: `public.products` (via Sync-FB-PG) lido por `catalog_products`; `STR_MOSTRAR_NO_PDV` → `product_pos_settings.hide_on_pos`. Antes: `products` (obsoleta) |
| `MIDIAS.TBL_PRODUTO.FOTO_PRODUTO` | desde a 0005: `public.products.image_url`. Antes: `product_images` (obsoleta) |
| `TBL_UNIDADE` (N_CODIGOUNIDADE, STR_UNIDADE) | desde a 0005: `public.units`. Antes: `units` (obsoleta) |
| tabela NCM (inferido) | `ncm_codes` |
| forma de pagamento (inferido) | `payment_methods`; preferências → `payment_method_preferences` |
| tPag NFC-e (inferido) | `nfce_payment_types` |
| bancos | `banks` |
| contas bancárias da empresa | `company_bank_accounts` |
| contas bancárias do cliente (cheque) | `customer_bank_accounts` |
| adquirente / operadora / DCP | `card_acquirers` / `card_brands` / `card_plans` |
| transação TEF (sem registro no legado) | `tef_transactions`, `tef_events` |
| cliente (inferido) | `customers`, `customer_phones`, `customer_addresses` |
| funcionário entregador (inferido) | `delivery_drivers` |
| `TBL_COMANDA` (ID_COMANDA, STATUS_COMANDA, STR_EXCLUIDO) | `tabs` (number, status, deleted_at) |
| `TBL_MOV_COMANDA` (COMANDA, STR_NUMERO_MESA, STR_NOME_CLIENTE, N_TOTAL_ITEM, D_H_MOVIMENTO, STATUS_COMANDA) | `tab_items` (tab_id, total, created_at, status) + `tabs` (table_number, customer_name) |
| NFC-e (stub no legado) | `nfce_documents`, `nfce_number_sequences` |
| UF (módulo CBS) / cidade | `states` / `cities` |
