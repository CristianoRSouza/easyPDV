# Integração do PDV com o schema `public` — levantamento

Data: 2026-12-10. Investigação **somente leitura** (banco dev + código). Nada foi alterado em nenhum projeto.

Legenda: **[FATO]** = verificado no banco ou no código (com caminho:linha). **[INFERÊNCIA]** = dedução a
partir de nomes, comentários ou documentação, sem o código do escritor à mão.

Abreviações de caminho:
- `SYNC` = `C:\Users\crist\Desktop\easyFoodSyncV2` (reescrita do `EasyFoodService-Sync-PG-SB`, mesmo SQL)
- `MGR` = `C:\Users\crist\Desktop\easyfoodmanagerWEB` (Manager Electron/web legado)
- `MGR2` = `C:\Users\crist\Desktop\oficiais\EasyFoodManager-V2` (Manager Next + migrações Supabase)
- `MENU` = `C:\Users\crist\Desktop\easyMenuV2`
- `PDVV` = `C:\Users\crist\Desktop\easyPDVvelho`

---

## 0. Conclusões em uma página

1. **O banco de desenvolvimento NÃO representa uma loja real.** [FATO] O `easyfood` do contêiner
   `easyfoodmanager-api-postgres` está vazio (todas as tabelas com 0 linhas) e foi criado pelo projeto
   `C:\Users\crist\Desktop\easyfoodmanagerAPI` (label `com.docker.compose.project.working_dir` do
   contêiner) — pasta que **não existe mais** no Desktop. Ele tem **um único gatilho** em `public`
   (`trg_nfce_totem_config_ecb_sync_outbox`). Numa loja real, o Sync instala gatilhos de outbox em
   quase todas as tabelas (seção 2), os `status` são **enums** (`'open'::order_status`,
   `SYNC/sql/020_command_orders_multi_tenant.sql:62`) e há colunas que o dev não tem
   (`products.legacy_id`, `products.unit_code`, `order_items.unit_code`, `nfce_series_config` com
   `uk_nfce_series_issuer_legacy`, `nfce_notes` com `UNIQUE(number, serie, model)`). **Qualquer teste
   de integração feito só no banco dev vai esconder o efeito do Sync.** É preciso um dump de schema
   (`pg_dump -s`) de uma loja de homologação.
2. **`public.orders` / `order_items` são as COMANDAS da loja**, não vendas. [FATO] Uma linha de `orders`
   = uma comanda (número físico em `barcode`, mesa em `table_name`); `order_items` = item lançado na
   comanda. Elas sobem para `command.orders`/`command.order_items` na nuvem (gatilhos da
   `SYNC/sql/021`) e os itens `origin='totem'` não sincronizados **descem para o Firebird**
   (`TBL_MOV_COMANDA`) pelo Sync-FB-PG (`MGR/docs/PG-TO-FB-FIXES.md:9-24`).
3. **`public.transactions` = pagamento (TEF/PIX/dinheiro) de uma ou mais comandas** (`order_ids uuid[]`),
   sobe para `command.transactions`. **`public.nfce_*` = NFC-e emitidas pelos totens** (via serviço
   emissor), sobem para o schema `nfce` na nuvem. Não há em `public` nada de caixa, operador de caixa,
   cliente, forma de pagamento cadastrável, crediário, cheque, delivery.
4. **As vendas do PDV Delphi iam só para o Firebird** (`TBL_VENDACUPOM`, `TBL_CONTROLECAIXA`…). [FATO]
   `PDVV/delphi-server/controllers/VendaController.pas:149-150` (`INSERT INTO TBL_VENDACUPOM`), conexão
   `DriverID=FB`. O PG local nunca recebeu venda de caixa; a emissão de NFC-e no servidor Delphi do
   repositório é **stub** (`NFCeController.pas`, chave `'1'×44` simulada).
5. **Gravar venda do PDV em `orders`/`order_items` é arriscado e, com o enum atual da nuvem,
   quebra o Sync** se usar `origin` próprio: a nuvem só aceita `system|totem`
   (`SYNC/src/modules/aplicacao-nuvem/application/aplicadores/command-order-items.ts:65-67`). Usar
   `origin='totem'` faz o Sync-FB-PG **lançar a venda no Firebird como item de comanda**. Usar
   `origin='system'` é o valor dos itens que **vieram** do Firebird (inferência) — mentira sobre a
   origem e comportamento do Sync-FB-PG desconhecido.
6. **Numeração NFC-e: colisão real** se o PDV usar uma série que algum totem já usa. A loja tem
   `UNIQUE(number, serie, model)` em `nfce_notes` (sem ambiente) e a nuvem tem
   `UNIQUE(company_id, store_id, number, serie, model)`; a SEFAZ rejeita duplicidade. O PDV precisa de
   série **exclusiva e registrada** em `nfce_series_config`, senão o Manager pode oferecer a mesma série
   a um totem.
7. **Recomendação:** ler `products`/`units`/`product_fiscal`/`nfce_issuer_config` de `public`; gravar
   **NFC-e** em `public.nfce_*` (é o que o Manager mostra e o que vai à nuvem) com série própria;
   **não** gravar venda em `orders`/`order_items` até o negócio decidir como uma venda de balcão deve
   aparecer (seção 7). Tudo de caixa/operador/cliente/pagamento/TEF fica em `pdv`.

---

## 1. Quem são os atores (escritores do `public` numa loja)

| Ator | O que é | Onde está o código | Escreve em `public` |
|---|---|---|---|
| **Totem (EasyCommandPay Totem)** | autoatendimento: lança itens em comanda, cobra TEF/PIX, emite NFC-e | **não está em nenhum repo investigado** | `orders`, `order_items` (`origin='totem'`), `transactions`, `nfce_notes` e filhas, `nfce_series_config.current_number` — [INFERÊNCIA] por exclusão: nenhum projeto lido faz esses INSERTs, e o schema tem `totem_name`, `totem_config_id`, `get_next_nfce_number_for_totem` |
| **Serviço emissor NFC-e (`nfce_service_agent`, ACBr)** | processa a fila de notas (status, contingência, reconciliação) | não está nos repos | `nfce_notes` (status, XML, protocolo), `nfce_logs`, `nfce_events` — [INFERÊNCIA] `MGR/src/lib/data-service.ts:813-870` fala em "fila automática de reenvio" e "worker fará inutilização" |
| **Sync-FB-PG ("EasyCommandPay-Sync-Service")** | ponte Firebird ↔ PG da loja | **fora dos repos** (`SYNC/docs/decisoes-pendentes.md:23-32`: "está fora deste repositório") | cria/fecha `orders`/`order_items` vindos do Firebird; marca `synced_to_fb`/`fb_id`; fecha comanda no FB e grava `fb_sale_id`/`fb_cash_register_id`; popula `products`/`units` [INFERÊNCIA forte, ver §3] |
| **Sync-PG-SB (`easyFoodSyncV2`)** | ponte PG da loja ↔ Supabase (outbox/inbox em `ecb_sync`) | `SYNC` | instala gatilhos; aplica nuvem→loja **só**: `admin_users`/roles, licenças, `nfce_totem_config` (+audit), `nfce_service_agent`, `pixnopdv_store_credentials`, comandas do cardápio (`totem_name='CARDAPIO-DIGITAL'`) e `menu.tickets` (`SYNC/src/modules/aplicacao-loja/application/aplicadores/`). [FATO] `colunas-locais.ts:6-8`: *"As tabelas de comanda da loja NÃO são deste serviço: quem as cria é o POS/Sync-FB-PG"* |
| **EasyFood Manager (Modo 1, Electron + PG)** | painel | `MGR/src/lib/data-service.ts` | **não** escreve `products`/`orders`/`transactions`. Escreve: correção/reprocessamento de NFC-e (`:815-881`, `:1035-1122`), `nfce_issuer_config` (`:3331`), `nfce_totem_config` (`:4506`, `:4799`), `nfce_series_config` (`:4309`, `:4355`), `nfce_service_agent` (`:5253`) |
| **API Admin local (`easyfoodmanagerAPI`, porta 4080)** | backend "LAN" do Manager V2 | pasta removida do Desktop | criou o banco dev; login por `admin_users` (inferência, `MGR2/README.md` tabela BACKEND=lan) |
| **EasyMenu (cardápio)** | pedidos por QR | `MENU` | grava **na nuvem** (`command.orders`/`order_items`, `MENU/backend/src/modules/pedidos/infrastructure/comandas-pg.ts:10`), que desce para a loja pelo Sync V2 |
| **Back-Nuvem (EasyFood API)** | API da nuvem | `oficiais/EasyFoodManager-Back-Nuvem(-V2)` | só Supabase, não toca o PG da loja |

---

## 2. Tabela por tabela

"Gatilho na loja real" = instalado pelo Sync (`SYNC/sql/…`). No banco dev **nenhum** existe, exceto o de
`nfce_totem_config`. Todos os gatilhos de outbox são `AFTER INSERT OR UPDATE OR DELETE FOR EACH ROW`,
ignoram UPDATE sem mudança de negócio e pegam o tenant da linha ou de `ecb_sync.site_identity` (id=1);
se não achar tenant, **lançam exceção e abortam a gravação** (ex.: `021:135-138`).

### 2.1 Cadastros (lidos pelo PDV)

| Tabela | Colunas / chaves (dev) | Gatilho na loja real | Significado e fluxo | Escritor / leitor |
|---|---|---|---|---|
| `products` | `id uuid` PK; `description`, `sale_price numeric(10,2)`, `barcode varchar(50) NOT NULL`, `stock_quantity`, `image_url`, `image_updated_at`, `is_active`, `unit_id`→`units` (SET NULL), `legacy_code int`, `company_id`, `store_id`. Índice parcial `idx_products_ativos`. **Sem UNIQUE em barcode.** Loja real: `legacy_id`, `unit_code` (`SYNC/sql/010_public_products_sync.sql:36-38`) | `trg_products_ecb_sync_outbox` → `public.pv_products` na nuvem (`010:96`) | produto de venda. `legacy_id` = **`N_CODIGOPRODUTO` do Firebird** [FATO] `SYNC/.../aplicadores/pv-products.ts:87`. Só **sobe** (não há aplicador nuvem→loja de produto) | Escritor: Sync-FB-PG a partir de `TBL_PRODUTO` [INFERÊNCIA]. Leitores: Manager (`data-service.ts:391`), totem, Sync |
| `product_fiscal` | PK = `product_id` (FK CASCADE); `ncm`, `cfop` (def. 5102), `fiscal_unit`, `cest`, `icms_origin`, `cst_icms`, `csosn` (def. 400), alíquotas ICMS/PIS/COFINS, IBS/CBS (`ibscbs_tax_class_code`), alíquotas IBPT (`aliquota_nacional/importado/estadual`) | `trg_product_fiscal_ecb_sync_outbox` → `nfce.product_fiscal` (`037:95`) | dados fiscais 1:1 do produto (o que vai no `det/prod` e impostos da NFC-e) | Escritor: Sync-FB-PG [INFERÊNCIA]. Leitor: Manager (`data-service.ts:1846`), emissor |
| `units` | `id uuid`; `legacy_code`, `description`, `short_description varchar(10)`, `is_fractional` | `trg_units_ecb_sync_outbox` → `public.pv_product_units` (`005:122`) | unidade (UN, KG); `is_fractional` = vendido por peso | Sync-FB-PG [INFERÊNCIA]; Manager lê (`:1827`) |
| `nfce_issuer_config` | emitente: CNPJ, IE, CRT, endereço, `environment` (def. 2), `nfce_serie`, certificado (path/senha/validade), CSC (`nfce_security_code[_id]`), TEF Admin, **`aditum_tef_*_encrypted` / `apikey_easyerp_encrypted`** (cifra `enc:v1:`), **`companyid_easyerp`/`storeid_easyerp`** | loja real: `trg_nfce_issuer_config_sync_site_identity` (`007:61-65`, alimenta `site_identity`) e `trg_nfce_issuer_config_ecb_sync_outbox` → `nfce.issuer_config` (`032:108`) | **a loja/emitente** e a âncora do tenant | Manager escreve (`:3331`); emissor/totem leem |
| `nfce_totem_config` | por totem: nome (UNIQUE), impressora, URLs do serviço NFC-e/TEF/PIX, Aditum cifrado, formas habilitadas, `app_mode` CHECK demo/homologacao/producao, `nfce_environment` CHECK 1/2, `nfce_serie` | **existe no dev**: `trg_nfce_totem_config_ecb_sync_outbox` → `devices.totem_config` (função lida via `pg_get_functiondef`; respeita `ecb_sync.applying_remote`) | **dispositivo** (totem). Bidirecional com a nuvem (046/068/069) e ligado a licença `billing.device_licenses` | Manager (`:4506`, `:4799`) e nuvem |
| `nfce_series_config` | `issuer_id`→issuer (CASCADE), `agent_id`, `totem_config_id`→totem (CASCADE), `serie`, `model` (65), `current_number`, `initial_number`, `final_number`, `environment`, contingência, `total_issued`. Loja real: `uk_nfce_series_totem (totem_config_id, serie, model, environment)` (`108:84-86`) e **`uk_nfce_series_issuer_legacy (issuer_id, serie, model, environment) WHERE agent_id IS NULL`** (`105:109-111`) — **uma série tem um único dono por emitente+ambiente** | nenhum de outbox | **contador nNF por totem**. Incremento atômico em `public.get_next_nfce_number_for_totem(totem, serie, model, env)` (`108:159-245`, `UPDATE … RETURNING`) | Manager cria/transfere (`data-service.ts:4306-4370`); totem incrementa |
| `admin_users` | `id`, `email` UNIQUE, `password_hash`, `password_set_at`. Loja real (+065): `full_name`, `is_active`, `is_system_admin`, `cloud_synced_at` e tabela `admin_user_roles` (`065:23-30`) | nuvem→loja (`066`, aplicador `admin-users.ts`) | **administradores do Manager** (espelho de `auth.users`/`pb_profiles` da nuvem), login offline do Manager. Hash local gerado no 1º login online (`065:15-17`). **Não são operadores de caixa** | Sync (desce) e API Admin local |

### 2.2 Movimento

| Tabela | Colunas / chaves | Gatilho na loja real | Significado |
|---|---|---|---|
| `orders` | `id uuid`; `barcode varchar(50) NOT NULL` (nº da comanda), `customer_name`, `table_name NOT NULL ''`, `totem_name`, `status` CHECK **open/closed/cancelled** (loja real: enum `order_status`), `total`, `fb_sale_id`, `fb_cash_register_id`, `sync_close_pending/attempts/last_error/requested_at`, `sync_closed_to_fb_at`, tenant. Loja real: **`idx_orders_open_barcode_tenant_unique (company_id, store_id, barcode) WHERE status='open'`** (`020:60-64`) — uma comanda aberta por número | `trg_orders_ecb_sync_outbox` → `command.orders` (`021:153-158`; WHEN anti-loop `121`) | **comanda**. Nasce no Firebird (Delphi) e desce pelo Sync-FB-PG, ou no totem, ou no cardápio (`barcode='MESA-n'`, `totem_name='CARDAPIO-DIGITAL'`). Fechada no PG ⇒ Sync-FB-PG fecha no FB e registra a venda Firebird em `fb_sale_id` / caixa em `fb_cash_register_id` [INFERÊNCIA pelos nomes + `MGR/src/pages/Orders.tsx:393-400`]. Fechada no FB ⇒ fecha no PG (`MGR/docs/CLOSED-ORDERS-SYNC.md:21,38`) |
| `order_items` | `id`; `order_id`→orders CASCADE; `product_id`→products SET NULL; `product_name`, `product_barcode`, `quantity numeric(15,3)`, `unit_price`, `subtotal`, `unit_id`, **`origin` def. `'totem'`**, **`status` def. `'active'`** (active/cancelled), **`synced_to_fb` def. false**, `fb_id`, `cancel_synced_at`, tenant. Loja real: `unit_code` | `trg_order_items_ecb_sync_outbox` → `command.order_items` com `order_created_at` (`021:254-259`); exige a order existir (`021:215-218`) | **item de comanda**. `origin='totem'` = lançado fora do caixa (totem/cardápio), pendente de ir ao FB; `origin='system'` = veio do Firebird [INFERÊNCIA]. Sync-FB-PG envia ao FB `WHERE origin='totem' AND status='active' AND synced_to_fb=false AND fb_id IS NULL AND o.status IN ('open','closed')` (`MGR/docs/PG-TO-FB-FIXES.md:20-24`). Manager **bloqueia fechar** comanda com item totem não sincronizado (`MGR/src/pages/Orders.tsx:389-391`) |
| `transactions` | `id`; **`order_ids uuid[] NOT NULL`**, `payment_method varchar(20)`, `amount`, `installments`, `nsu`, `authorization_code`, `tef_transaction_id`, `status` def. pending, `tef_result jsonb`, `provider_result jsonb`, `pix_*`, tenant. Sem FK para orders (array) | `trg_transactions_bfill_tenant_site_identity` BEFORE (`024:83`) + `trg_transactions_ecb_sync_outbox` → `command.transactions` (`024:185`) | **pagamento** de 1..N comandas (TEF/PIX do totem). Nuvem só aceita `payment_method` ∈ credit/debit/pix/cash/meal_voucher/food_voucher e `order_ids` não vazio (`aplicadores/command-transactions.ts:35,40-41`); status ∈ enum `command.transaction_status` (pending, tef_requested, processing, approved, declined, failed, cancelled, rejected, aborted) — `MGR2/supabase/migrations/20260421100000_command_transactions_partitioned.sql:19-28` + `20260506001356…sql:1`. Relatórios do Manager contam `status='approved'` e só os métodos TEF (`MGR/src/lib/data-service.ts:2877-2879`) |
| `nfce_notes` | `id`; `number`, `serie`, `model` (65), `access_key` UNIQUE, `order_id`→orders, `transaction_id`→transactions, `status` (draft, sending, authorized, rejected, denied, cancelled, unusable, inutilized, manual_review — `MGR/src/types/nfce.types.ts:4-13`), totais, XMLs, contingência/reconciliação, **`synced_to_fb`/`fb_note_id`**, `agent_id`, `totem_config_id`, tenant. Loja real: **`uk_nfce_notes_number_serie UNIQUE(number, serie, model)`** (`MGR/docs/db-schema/nfce_notes.sql:54`) e gatilhos de totais | `trg_nfce_notes_ecb_sync_outbox` → `nfce.notes` (`026:213`); tenant pela linha, pela order/transaction ou `site_identity` | **NFC-e** (uma linha por documento). `synced_to_fb`/`fb_note_id` = espelho no Firebird `TBL_NOTAFISCAL` (`MGR/docs/fiscal-supabase-migration/INVENTARIO-PG-LOCAL.md:84`) |
| `nfce_items` | `note_id`→notes CASCADE, `item_number` (UNIQUE com note), `order_item_id`→order_items, código, EAN, descrição, NCM, CFOP, unidades, quantidades, preços, descontos | → `nfce.items` (`028`) | linha `det/prod`. Gatilho de totais na nota (INVENTARIO:113) |
| `nfce_items_icms/_pis/_cofins/_tax` (+`_ibscbs` na loja real) | 1:1 por `item_id` (UNIQUE) | → `nfce.items_*` (`030`) | grupos N/Q/S/M (vTotTrib) |
| `nfce_payments` | `note_id`, `payment_number` (UNIQUE com note), `payment_method varchar(2)` (**tPag**), valor, `integration_type`, CNPJ credenciadora, `card_brand`, `authorization_number`, `change_value` | → `nfce.payments` (`029`) | `detPag` |
| `nfce_issuer`, `nfce_identification`, `nfce_recipient`, `nfce_additional_info` | 1:1 por `note_id` | → `nfce.issuer/identification/recipient/additional_info` (`027`, `028`) | snapshot do emitente, grupo `ide` (cUF, cNF, série, nº, tpAmb…), destinatário (CPF/CNPJ), infAdic |
| `nfce_events` | `note_id`, `event_type`, `event_sequence` (UNIQUE), XMLs, `situation` | → `nfce.events` (`029`) | cancelamento, CC-e |
| `nfce_issued` | `transaction_id`, `nfce_number`, `access_key`, `cpf`, URLs | → `nfce.issued` (`031`, "se existir") | **não usada** pelo fluxo atual (INVENTARIO:49-54) |

### 2.3 `ecb_sync` [FATO, dev]

- `outbox (event_id, entity_name, entity_id, op I/U/D, payload jsonb, company_id NOT NULL, store_id NOT NULL, changed_at, dispatch_status pending/dispatched/failed)` — o worker da loja empurra para a inbox da nuvem.
- `inbox (… origin local/supabase, apply_status pending/applied/failed, retry_count, next_retry_after)` — eventos vindos da nuvem.
- `site_identity (id=1, company_id, store_id)` — identidade da loja.
- Loja real ainda tem `sync_service_settings`, `dead_letter`, `fn_outbox_enqueue_row` (`SYNC/sql/README.md:17,26`).
- Mecanismo anti-eco: `SET LOCAL ecb_sync.applying_remote = 'true'` no apply; os gatilhos não disparam (`121:25-45`).

---

## 3. Fluxos

**Produtos/unidades/fiscal:** Firebird `TBL_PRODUTO`/`TBL_UNIDADE` → (Sync-FB-PG) → `public.products`/`units`/`product_fiscal` → (gatilhos) → nuvem `pv_products`/`pv_product_units`/`nfce.product_fiscal`. Não há caminho nuvem→loja para produto. [FATO na parte PG→nuvem; INFERÊNCIA na parte FB→PG: o PG guarda `legacy_id = N_CODIGOPRODUTO` (`pv-products.ts:87`), o Manager não escreve produto, e nenhum repo investigado insere em `products`.] **Consequência: o cadastro mestre de produto continua no ERP Delphi/Firebird.**

**Comandas:** Firebird (PDV Delphi abre comanda) ⇄ Sync-FB-PG ⇄ `public.orders/order_items` ⇄ Sync-PG-SB ⇄ nuvem `command.*` ⇄ EasyMenu/Manager. Itens do totem/cardápio sobem ao Firebird; fechamento é bidirecional (`MGR/docs/PG-TO-FB-FIXES.md:132-141`).

**Pagamentos:** totem grava `transactions` → sobe para `command.transactions`. Não há evidência de envio de `transactions` ao Firebird; a venda no Firebird nasce do **fechamento da comanda** (`fb_sale_id`, `fb_cash_register_id`) [INFERÊNCIA].

**NFC-e:** totem + serviço emissor gravam `nfce_notes` e filhas → sobem para `nfce.*` (Manager cloud mostra). `synced_to_fb` indica espelho em `TBL_NOTAFISCAL` [INFERÊNCIA pela doc]. O Manager local corrige/reprocessa só em `manual_review` (regra do CLAUDE.md do Manager).

**PDV Delphi (legado):** tudo no Firebird — `TBL_CONTROLECAIXA`, `TBL_VENDACUPOM`, `TBL_OPERADOR`, `TBL_CADASTROTERMINAL`, `TBL_COMANDA`/`TBL_MOV_COMANDA` (`PDVV/delphi-server/controllers/*.pas`). O PG da loja não recebia venda de caixa; só via a comanda pelo Sync-FB-PG.

---

## 4. Existe em `public`…? [FATO — lista completa de tabelas do banco dev]

| Conceito | Em `public`? |
|---|---|
| Clientes | **Não.** Só `nfce_recipient` (snapshot do destinatário por nota) e `orders.customer_name` (texto) |
| Formas de pagamento (cadastro) | **Não.** Há vocabulários fixos: `transactions.payment_method` (credit/debit/pix/cash/meal_voucher/food_voucher) e `nfce_payments.payment_method` (tPag). Flags por totem em `nfce_totem_config.payment_*_enabled` |
| Operadores / vendedores / supervisores | **Não.** `admin_users` = admins do Manager (vêm da nuvem) |
| Caixa (abertura, sangria, fechamento) | **Não.** Só a referência `orders.fb_cash_register_id` ao caixa **do Firebird** |
| Terminal / PDV | **Não.** Mais próximo: `nfce_totem_config` (dispositivo com série e licença) |
| TEF | Credenciais Aditum cifradas em `nfce_issuer_config` e `nfce_totem_config`; resultado em `transactions.tef_result`. Não há tabela de transações TEF por terminal |
| Crediário/parcelas a receber, cheque, delivery/motoboy, bancos, adquirentes/bandeiras/planos | **Não** |
| NCM / UF / município | `cbs_*` (tabelas da reforma tributária: `cbs_state`, `cbs_municipality`, `cbs_selective_tax_ncm`…) — vazias no dev; não há tabela geral de NCM com vigência |

---

## 5. Multi-loja (`company_id` / `store_id`)

[FATO] O POS é **uma loja só** (`065:10`, "POS = 1 loja apenas (NAO multi-tenant local)"). Os UUIDs são os
de `pv_companies`/`pv_stores` da nuvem e chegam assim:

1. `nfce_issuer_config.companyid_easyerp` / `storeid_easyerp` (emitente ativo) — preenchidos no
   provisionamento (Manager / `ProvisionTenantFromNfceIssuerJob`, citado em `116:37-38`).
2. Gatilho `trg_nfce_issuer_config_sync_site_identity` copia para `ecb_sync.site_identity` (id=1)
   (`007:17-65`; garantido no boot por `116`).
3. Cada gatilho de outbox usa o tenant da linha ou cai em `site_identity`; `transactions` tem gatilho
   BEFORE que preenche a coluna (`024:37-86`). Sem identidade, **o INSERT falha** (exceção no gatilho).

**Para o PDV:** basta ler `ecb_sync.site_identity` (ou o emitente ativo) e gravar `company_id/store_id`
explicitamente nas linhas de `public` — não depender do fallback. O `pdv.stores` vira redundante com
`nfce_issuer_config` (ver §7).

---

## 6. Riscos de o PDV gravar em `orders` / `order_items` / `transactions` / `nfce_*`

| # | Risco | Gravidade | Base |
|---|---|---|---|
| R1 | **Sobe para a nuvem, sim.** Toda gravação em `orders`, `order_items`, `transactions`, `nfce_*` gera evento de outbox e aparece no Manager cloud (comandas, transações, NFC-e) | esperado | gatilhos `021`, `024`, `026-030` |
| R2 | **`origin` fora de `system|totem` falha na nuvem** (evento `failed` na inbox, linha nunca chega). Criar `origin='pdv'` exige migração no enum `command.item_origin` (MGR2) **e** no aplicador do Sync | alta | `command-order-items.ts:65-67`; `MGR2/supabase/migrations/20260417140000_command_orders_partitioned.sql:20` |
| R3 | **`origin='totem'` (o default!) + `synced_to_fb=false` (default!) ⇒ o Sync-FB-PG lança a venda do PDV no Firebird como item de comanda**, e no fechamento cria uma venda no caixa Firebird (`fb_sale_id`). Venda contada duas vezes se o PDV também tiver caixa próprio | **crítica** | `MGR/docs/PG-TO-FB-FIXES.md:20-24` |
| R4 | `origin='system'` com `synced_to_fb=true` evita o envio, mas finge que o item veio do Firebird; não se sabe se o Sync-FB-PG apaga/reconcilia itens `system` sem par no FB (código fora dos repos) | alta, desconhecida | — |
| R5 | **O Manager mostraria a venda como comanda**: tela Comandas, contagem de "comandas abertas" (`data-service.ts:2630`), status "Sem vínculo FB" (`Orders.tsx:393-400`). Se ficar `open`, ocupa o `barcode` (índice único de comanda aberta, `020:60-64`) e pode colidir com comanda física de mesmo número | média | — |
| R6 | `transactions` exige `order_ids` não vazio na nuvem (`command-transactions.ts:35`) — logo **toda transação precisa de uma `orders`**. Métodos do PDV sem par (cheque, crediário/a prazo, convênio, delivery) **falham** na nuvem; dinheiro vira `cash`, que os relatórios TEF do Manager ignoram (`data-service.ts:2878`) | alta | — |
| R7 | **Colisão de numeração NFC-e**: loja `UNIQUE(number, serie, model)` (sem ambiente nem totem); nuvem `UNIQUE(company_id, store_id, number, serie, model)` por partição semestral (`MGR2/…/20260422120100_nfce_document_tables_partitioned.sql:183`); SEFAZ numera por CNPJ+modelo+série. Hoje o seed do PDV usa séries 1, 2, 3 e o totem usa por padrão a série do emitente (1) (`107:34-51`). Há histórico de falha real por isso (`SYNC/sql/086_replay_nfce_notes_inbox_uq_num_serie_failures.sql`) | **crítica** | — |
| R8 | Série do PDV não registrada em `nfce_series_config` fica invisível para a checagem do Manager ("série de outro totem", commit `a790431`); registrada com `totem_config_id NULL` vira série **sem dono ativo**, que o Manager oferece para **transferência** a um totem (`data-service.ts:4342-4351`) | alta | — |
| R9 | `nfce_notes.synced_to_fb` default false: o Sync-FB-PG pode levar a nota ao Firebird `TBL_NOTAFISCAL` [INFERÊNCIA]. Pode ser desejado (o ERP enxerga a nota) ou duplicar, se o Firebird também receber a venda | média | INVENTARIO:84 |
| R10 | O serviço emissor (`nfce_service_agent`) processa notas em fila por status/contingência; uma nota do PDV com status que ele reconhece (`draft`, `unusable`, `pending_reconcile_origin`…) pode ser **reprocessada por ele** [INFERÊNCIA] — o PDV deve gravar já `authorized`/final, ou o negócio decide se o PDV emite pelo mesmo serviço | média | `data-service.ts:813-870` |
| R11 | Gatilhos abortam INSERT sem tenant ⇒ falha de venda no caixa se `site_identity` não existir | média | `021:135-138` |
| R12 | Gravação de `nfce_*` sem as filhas que o Manager/nuvem esperam (identification, issuer, items, payments) deixa a nota incompleta no Manager (detalhe junta essas tabelas, `data-service.ts:1583+`) | média | — |
| R13 | Banco dev ≠ loja (sem gatilhos, sem enums, colunas diferentes): testes passam no dev e quebram na loja | alta | §0.1 |

---

## 7. Proposta de mapeamento `pdv` → `public`

Legenda: **L** = passa a ler de `public.X`; **G** = grava em `public.Y`; **P** = fica em `pdv`.

| `pdv.*` | Destino | Justificativa | Lacunas / observações |
|---|---|---|---|
| `products` | **L** `public.products` + `product_fiscal` | cadastro mestre vem do ERP; o Manager e a nuvem já usam essa fonte | `code` int ← `legacy_id`/`legacy_code` (confirmar nome na loja); `name`←`description`; `price`←`sale_price`; `ncm`←`product_fiscal.ncm`. **Faltam:** `show_on_pos` (a nuvem tem `show_in_pos` em `pv_products`, mas está `false` nos produtos do totem — `MENU/docs/decisoes-pendentes.md:36-46`), grupo/categoria, `deleted_at` (só `is_active`), tabela de preço, UNIQUE de barcode. `/nfce/corrigir-ncm` **não pode** gravar em `products` (o Sync-FB-PG sobrescreve) — vira só correção no item da venda ou fluxo no ERP |
| `product_images` | **L** `public.products.image_url` | já existe | URL pode ser `http://127.0.0.1:3001/…` (servidor de imagens local) — serve para o PDV na loja |
| `units` | **L** `public.units` | idem | `code`←`legacy_code`; `symbol`←`short_description`; `is_fractional` = balança |
| `ncm_codes` | **P** (ou `cbs_*` se houver NCM) | `public` não tem tabela de NCM com vigência | — |
| `states`, `cities`, `banks`, `nfce_payment_types` | **P** | referência própria; `cbs_state`/`cbs_municipality` existem mas vazios no dev | avaliar reaproveitar `cbs_*` |
| `stores` | **L** `public.nfce_issuer_config` (emitente ativo) + `ecb_sync.site_identity` | é a loja/emitente e o tenant; Manager edita | `pdv.stores` vira cache ou some. CSC em `nfce_security_code[_id]` |
| `store_certificates` | **L** `nfce_issuer_config.certificate_*` / `nfce_certificate_store` (loja real) | certificado já está lá | senha/PFX cifrados (`enc:v1:`, chave `SENSITIVE_SECRET_MASTER_KEY_BASE64` compartilhada com o Sync) — **decisão de segurança** |
| `tef_settings` | **P** (ou L de `nfce_issuer_config.aditum_tef_*_encrypted`) | credencial Aditum já existe cifrada no emitente | decidir se o PDV decifra a mesma credencial |
| `terminals` | **P** (+ opcional registro em `nfce_totem_config`) | `public` não tem PDV; usar `nfce_totem_config` cria licença/`devices.totem_config` na nuvem | **decisão de negócio** (ver D3) |
| `nfce_number_sequences` | **G/L** `public.nfce_series_config` | única forma de a série do PDV ser vista pelo Manager e não ser dada a um totem | precisa de dono: `totem_config_id` (se o PDV for "dispositivo") ou nova coluna/convenção. Incremento atômico como `get_next_nfce_number_for_totem` |
| `operators`, `access_levels`, `protected_operations`, `release_authorizations` | **P** | não existe em `public`; `admin_users` são admins do Manager | decidir se gerente do Manager pode liberar no PDV (D6) |
| `cash_sessions`, `cash_movements` | **P** | não existe em `public` | o Manager não verá caixa sem tela nova |
| `customers` (+ phones, addresses, bank_accounts) | **P** | não existe em `public` | o ERP Delphi tem clientes no Firebird — **decidir fonte** (D5) |
| `company_bank_accounts`, `card_acquirers`, `card_brands`, `card_plans`, `payment_methods`, `payment_method_preferences`, `payment_installments`, `sale_payment_checks`, `sale_deliveries`, `delivery_drivers` | **P** | sem equivalente | — |
| `tef_transactions`, `tef_events` | **P** (+ espelho opcional em `public.transactions`) | detalhe TEF do PDV; `transactions` exige `order_ids` | ver D2 |
| `sales`, `sale_items`, `sale_payments`, `sale_payment_cards` | **P** como fonte de verdade; espelho em `public` **só após D1/D2** | gravar em `orders/order_items` cai em R2-R6 | se o negócio quiser a venda no Manager: (a) `orders` com `barcode` próprio (ex.: `PDV-<terminal>-<sessão>-<cupom>`), `status='closed'`, `totem_name='PDV-<terminal>'`; itens `origin` = **novo valor `pdv`** (exige migração na nuvem + Sync + regra no Sync-FB-PG) ou `system` + `synced_to_fb=true`; (b) `transactions` por pagamento com método mapeável. Alternativa mais segura: o Manager ganhar leitura de `pdv.*` |
| `tabs`, `tab_items` | **L/G** `public.orders` / `order_items` | comanda é a mesma entidade que o totem/cardápio/Firebird usam; ter uma cópia em `pdv` diverge | `tabs.number`←`barcode`, `table_number`←`table_name`, `customer_name`. Receber comanda no PDV = fechar a `orders` (`status='closed'`) — o Sync-FB-PG então fecha no Firebird e **cria venda no caixa Firebird** (R3) — **decisão D4** |
| `nfce_documents` | **G** `public.nfce_notes` + `nfce_identification`, `nfce_issuer`, `nfce_items` (+ `_icms/_pis/_cofins/_tax`), `nfce_payments`, `nfce_recipient`, `nfce_events` (cancelamento) | é o que o Manager mostra e o que vai à nuvem; obrigação fiscal precisa de visão única | o PDV hoje **não tem** itens/pagamentos da nota (decisão 14 do `banco.md`) — terá de gravar as filhas. `is_simulated` não existe em `public` (nunca gravar nota simulada em `public`). `order_id`/`transaction_id` ficam NULL se D1 = não. Gravar `company_id`, `store_id`, `totem_config_id`/série própria, `emission_path='pdv'` (sugestão) e `synced_to_fb` conforme D7 |

---

## 8. Decisões de negócio pendentes (para o usuário/chefe)

- **D1. A venda de balcão do PDV deve aparecer no Manager como "comanda"?** Se sim, com qual cara
  (número, `totem_name`, status) e aceitando R5. Se não, o Manager precisa de tela que leia `pdv.*`
  (ou da nuvem, exigindo novo destino no Sync).
- **D2. A venda do PDV deve subir para a nuvem (`command.*`)?** Se sim: criar `origin='pdv'` no enum
  `command.item_origin` + aplicador do Sync + regra no Sync-FB-PG, e decidir o que fazer com métodos
  sem par na nuvem (cheque, a prazo, convênio, delivery) — ampliar `command.payment_method` ou não
  subir esses pagamentos.
- **D3. O PDV é um "dispositivo" como o totem?** Registrar cada terminal em `nfce_totem_config`
  dá dono à série NFC-e e aparece no Manager, mas cria `devices.totem_config` e licença
  (`billing.device_licenses`, que já prevê `device_type='pos'`) — implica cobrança/licenciamento.
- **D4. Quem é o caixa oficial: Firebird ou PDV novo?** Se o Delphi/Firebird continuar rodando, fechar
  comanda no PDV novo gera venda no caixa Firebird (R3) **e** no `pdv.cash_sessions` — dupla
  contagem. Se o Firebird sair de cena, o Sync-FB-PG (produtos, comandas) também precisa de substituto.
- **D5. Fonte de clientes, formas de pagamento, operadores:** continuam no `pdv` (cadastro novo) ou
  vêm do ERP Firebird? `public` não tem nenhum.
- **D6. Operadores × `admin_users`:** gerente do Manager pode liberar operação no PDV, ou são mundos
  separados?
- **D7. A NFC-e do PDV vai ao Firebird (`synced_to_fb`)?** Se o ERP precisa dela (livros fiscais), sim;
  se o PDV também lança venda no FB, cuidado com duplicidade.
- **D8. Quem emite a NFC-e do PDV:** o próprio PDV (ACBr próprio, como hoje simulado) ou o serviço
  emissor da loja (`nfce_service_agent`, o mesmo dos totens)? Isso define se o PDV grava nota
  `draft` (para o agente processar) ou já final.
- **D9. Série NFC-e por terminal de PDV:** reservar faixa (ex.: 50+) que nenhum totem use, e como
  registrar o dono em `nfce_series_config`.
- **D10. `/nfce/corrigir-ncm`:** corrigir NCM no cadastro é tarefa do ERP; o PDV só corrige no item da
  venda? (gravar em `public.products` seria sobrescrito pelo Sync-FB-PG.)

## 9. Lacunas desta investigação

- Código do **totem**, do **serviço emissor NFC-e** e do **Sync-FB-PG** não está em nenhum repo lido —
  tudo o que diz respeito a eles é INFERÊNCIA a partir de schema, docs e consumidores.
- O projeto **`easyfoodmanagerAPI`** (API Admin local, porta 4080, que criou o banco dev) não está mais
  no Desktop.
- Não houve acesso a uma loja real nem ao Supabase (`supabase-inspector` não conectou nesta sessão).
  **Próximo passo recomendado:** `pg_dump -s -n public -n ecb_sync` de uma loja de homologação,
  e `SELECT DISTINCT origin, synced_to_fb FROM order_items` / `SELECT DISTINCT serie FROM nfce_notes`
  para confirmar §2 e R7.
