-- 0002 — Cadastros: loja, certificado, terminal, configuração TEF, numeração da NFC-e, operadores,
-- motoboys, produtos, clientes (telefones, endereços, contas de cheque), contas da empresa,
-- adquirentes/bandeiras/planos de cartão, formas de pagamento e preferências.
--
-- Convenção de chaves: `id bigint generated always as identity` é a chave interna (FKs apontam para
-- ela). Onde o front legado usa um código numérico/textual e o manda de volta, há uma coluna `code`
-- única e estável — a API traduz code <-> id na borda.

-- ---------------------------------------------------------------------------------------------
-- Loja
create table pdv.stores (
  id                   bigint generated always as identity primary key,
  code                 integer not null,
  legal_name           text    not null,
  trade_name           text,
  tax_id               char(14) not null,
  state_registration   text,
  street               text,
  street_number        text,
  complement           text,
  district             text,
  city_code            integer references pdv.cities (ibge_code),
  zip_code             char(8),
  phone                text,
  is_local             boolean not null default true,
  nfce_environment     text    not null default 'homologation',
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint stores_code_key unique (code),
  constraint stores_tax_id_check check (tax_id ~ '^\d{14}$'),
  constraint stores_zip_code_check check (zip_code ~ '^\d{8}$'),
  constraint stores_nfce_environment_check check (nfce_environment in ('production', 'homologation'))
);
comment on table pdv.stores is 'Loja (emitente). FB: TBL_LOJA. Rota GET /loja/pdv.';
comment on column pdv.stores.code is 'FB: TBL_LOJA.N_CODIGOLOJA. API: codigoLoja / codigo_loja / CodigoLoja.';
comment on column pdv.stores.legal_name is 'FB: TBL_LOJA.STR_RAZAOSOCIAL. API: razaoSocial.';
comment on column pdv.stores.tax_id is 'CNPJ só com dígitos. FB: TBL_LOJA.STR_CNPJ. API: cnpj (e pinpad_body.cnpj).';
comment on column pdv.stores.city_code is 'Município IBGE. API: codigocidade, cidade, estado (via pdv.cities/pdv.states).';
comment on column pdv.stores.zip_code is 'API: cep.';
comment on column pdv.stores.is_local is 'FB: TBL_LOJA.STR_LOJALOCAL = ''S''. Na V2 a loja vem do terminal; a flag fica para o modo de loja única.';
comment on column pdv.stores.nfce_environment is 'Ambiente da NFC-e: production | homologation.';
create unique index stores_single_local_idx on pdv.stores ((true)) where is_local;
comment on index pdv.stores_single_local_idx is 'No máximo uma loja marcada como local (regra do /loja/pdv do legado).';

-- Certificado digital da loja (alerta e bloqueio da NFC-e)
create table pdv.store_certificates (
  id             bigint generated always as identity primary key,
  store_id       bigint not null references pdv.stores (id),
  subject        text   not null,
  serial_number  text,
  valid_from     date   not null,
  valid_until    date   not null,
  is_active      boolean not null default true,
  is_simulated   boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint store_certificates_validity_check check (valid_until >= valid_from)
);
comment on table pdv.store_certificates is 'Certificado A1 da loja. /nfce/verificar devolve statusCode 403 quando o ativo está vencido e alerta_certificado quando está perto de vencer.';
comment on column pdv.store_certificates.is_simulated is 'Certificado fictício do emissor simulado (decisoes.md, Hardware e fiscal).';
create unique index store_certificates_one_active_idx on pdv.store_certificates (store_id) where is_active;

-- Terminal
create table pdv.terminals (
  id                     bigint generated always as identity primary key,
  store_id               bigint  not null references pdv.stores (id),
  code                   integer not null,
  name                   text    not null,
  has_biometric_reader   boolean not null default false,
  nfce_series            integer not null default 1,
  is_active              boolean not null default true,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint terminals_code_key unique (code),
  constraint terminals_nfce_series_check check (nfce_series between 0 and 999)
);
comment on table pdv.terminals is 'Terminal (PDV físico). FB: TBL_CADASTROTERMINAL.';
comment on column pdv.terminals.code is 'FB: TBL_CADASTROTERMINAL.N_CODIGOTERMINAL. API: terminal.codigo / codigo_terminal / cod_terminal / codigoTerminal. Vai no token do login (decisoes.md item 10).';
comment on column pdv.terminals.name is 'FB: TBL_CADASTROTERMINAL.STR_DESCRICAO. API: terminal.nome.';
comment on column pdv.terminals.has_biometric_reader is 'API: leitor_biometrico_terminal "S"/"N".';
comment on column pdv.terminals.nfce_series is 'Série da NFC-e usada por este terminal (numeração em pdv.nfce_number_sequences).';
create unique index terminals_store_name_idx on pdv.terminals (store_id, upper(name));

-- Configuração do TEF (Aditum) por loja ou por terminal
create table pdv.tef_settings (
  id                          bigint generated always as identity primary key,
  store_id                    bigint not null references pdv.stores (id),
  terminal_id                 bigint references pdv.terminals (id),
  solution_title              text   not null default 'Solução TEF',
  tef_model                   text,
  access_token                text   not null,
  activation_code             text   not null,
  application_name            text   not null,
  application_version         text   not null,
  contactless                 boolean not null default true,
  approved_message            text,
  declined_message            text,
  initialization_message      text,
  processing_message          text,
  is_active                   boolean not null default true,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),
  constraint tef_settings_store_terminal_key unique nulls not distinct (store_id, terminal_id)
);
comment on table pdv.tef_settings is 'Credenciais do agente TEF local. Rota /venda/tef/ativar-pinpad (titulo_solucao_tef, modelo_tef, aditum_token, pinpad_body). Linha com terminal_id nulo = padrão da loja; linha com terminal = sobrescreve.';
comment on column pdv.tef_settings.access_token is 'SEGREDO. API: aditum_token (vai cru no header Authorization do agente local). Não logar.';
comment on column pdv.tef_settings.activation_code is 'SEGREDO. pinpad_body.activationCode.';
comment on column pdv.tef_settings.application_name is 'pinpad_body.applicationName.';
comment on column pdv.tef_settings.application_version is 'pinpad_body.applicationVersion.';
comment on column pdv.tef_settings.approved_message is 'pinpad_body.pinpadMessages.approvedMessage (idem declined/initialization/processing).';

-- Numeração da NFC-e por loja/modelo/série
create table pdv.nfce_number_sequences (
  store_id      bigint   not null references pdv.stores (id),
  model         smallint not null default 65,
  series        integer  not null,
  last_number   integer  not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (store_id, model, series),
  constraint nfce_number_sequences_last_number_check check (last_number between 0 and 999999999)
);
comment on table pdv.nfce_number_sequences is 'Último número de NFC-e usado por loja/modelo/série. A API reserva o próximo com UPDATE ... SET last_number = last_number + 1 RETURNING (trava a linha; sem buraco nem duplicata).';

-- ---------------------------------------------------------------------------------------------
-- Operador
create table pdv.operators (
  id                     bigint generated always as identity primary key,
  code                   integer not null,
  name                   text    not null,
  password_hash          text    not null,
  photo                  bytea,
  badge_code             text,
  access_level_id        bigint  not null references pdv.access_levels (id),
  skip_double_release    boolean not null default false,
  is_active              boolean not null default true,
  last_access_at         timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint operators_code_key unique (code),
  constraint operators_code_check check (code > 0),
  constraint operators_password_hash_check check (password_hash like '$2%')
);
comment on table pdv.operators is 'Operadores do PDV (também vendedores e supervisores). FB: TBL_OPERADOR.';
comment on column pdv.operators.code is 'FB: TBL_OPERADOR.N_CODIGOOPERADOR. API: codigoOperador / n_codigooperador / codigo_operador_digitado.';
comment on column pdv.operators.name is 'FB: TBL_OPERADOR.STR_NOMEOPERADOR. API: nomeOperador / str_nome.';
comment on column pdv.operators.password_hash is 'bcrypt via pgcrypto: crypt(senha, gen_salt(''bf'', 10)). Conferência: password_hash = crypt($1, password_hash). Vale para o login e para a senha de liberação (o legado usa a mesma senha, FB: STR_SENHA = UPPER(MD5(senha))).';
comment on column pdv.operators.photo is 'FB: TBL_OPERADOR.STR_FOTO. API: foto (base64).';
comment on column pdv.operators.badge_code is 'Crachá/cartão. API: str_codigocartao.';
comment on column pdv.operators.skip_double_release is 'Libera sozinho operações com dupla liberação. API: str_desativar_dupla_liberacao.';
comment on column pdv.operators.is_active is 'FB: TBL_OPERADOR.STR_ATIVO = ''S''. Inativo => 403 "Usuário inativo".';
comment on column pdv.operators.last_access_at is 'Último login/validação; base do /operador/ultimoacesso.';

-- Motoboy
create table pdv.delivery_drivers (
  id          bigint generated always as identity primary key,
  code        integer not null,
  name        text    not null,
  phone       text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint delivery_drivers_code_key unique (code)
);
comment on table pdv.delivery_drivers is 'Entregadores. Rota GET /motoboy/lista (codigoFuncionario, nomeCompleto). No legado é o cadastro de funcionários com função entregador (inferido).';
comment on column pdv.delivery_drivers.code is 'API: codigoFuncionario / CodigoMotoboy.';

-- ---------------------------------------------------------------------------------------------
-- Produto
create table pdv.products (
  id            bigint generated always as identity primary key,
  code          integer not null,
  barcode       text,
  name          text    not null,
  unit_id       bigint  not null references pdv.units (id),
  price         numeric(14,2) not null,
  cost_price    numeric(14,2) not null default 0,
  ncm           char(8),
  cest          char(7),
  cfop          char(4) not null default '5102',
  tax_origin    smallint not null default 0,
  is_service    boolean not null default false,
  is_weighable  boolean not null default false,
  show_on_pos   boolean not null default true,
  deleted_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint products_code_key unique (code),
  constraint products_price_check check (price >= 0),
  constraint products_cost_price_check check (cost_price >= 0),
  constraint products_ncm_check check (ncm ~ '^\d{8}$'),
  constraint products_cest_check check (cest ~ '^\d{7}$'),
  constraint products_cfop_check check (cfop ~ '^\d{4}$'),
  constraint products_tax_origin_check check (tax_origin between 0 and 8)
);
comment on table pdv.products is 'Produtos vendidos no PDV. FB: TBL_PRODUTO. Rota GET /produtos/pdv (deleted_at is null and show_on_pos, ordem por name).';
comment on column pdv.products.code is 'FB: TBL_PRODUTO.N_CODIGOPRODUTO. API: codigoProduto / n_codigoproduto.';
comment on column pdv.products.barcode is 'Código de barras ou código interno. FB: TBL_PRODUTO.STR_CODIGOPRODUTO. API: codigoBarras / str_codigoproduto.';
comment on column pdv.products.name is 'FB: TBL_PRODUTO.STR_DESCRICAO. API: descricao / str_descricao.';
comment on column pdv.products.price is 'Preço de venda da tabela 1. FB: TBL_PRODUTO.N_PRECOVENDA. API: precoVenda.';
comment on column pdv.products.ncm is 'NCM do cadastro (sem FK de propósito: pode estar vazio, inválido ou vencido — é isso que /nfce/validar-ncm aponta e /nfce/corrigir-ncm corrige).';
comment on column pdv.products.tax_origin is 'Origem da mercadoria (0 nacional ... 8), para o XML da NFC-e.';
comment on column pdv.products.is_service is 'Serviço (entra em desc_acre_*_serv) em vez de produto (desc_acre_*_prod).';
comment on column pdv.products.is_weighable is 'Vendido por peso na balança (unidade KG).';
comment on column pdv.products.show_on_pos is 'FB: TBL_PRODUTO.STR_MOSTRAR_NO_PDV = ''S''.';
comment on column pdv.products.deleted_at is 'FB: TBL_PRODUTO.STR_EXCLUIDO = ''S'' (exclusão lógica).';
create unique index products_barcode_idx on pdv.products (barcode) where barcode is not null and deleted_at is null;
create index products_name_trgm_idx on pdv.products using gin (name pdv.gin_trgm_ops);
create index products_pos_list_idx on pdv.products (name) where deleted_at is null and show_on_pos;

-- Foto do produto (separada para a listagem não carregar blobs)
create table pdv.product_images (
  product_id   bigint primary key references pdv.products (id) on delete cascade,
  mime_type    text  not null default 'image/jpeg',
  image        bytea not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
comment on table pdv.product_images is 'Foto do produto. FB: banco MIDIAS, TBL_PRODUTO.FOTO_PRODUTO. API: foto (base64) em /produtos/pdv e foto_base64 em /venda/aberta.';

-- ---------------------------------------------------------------------------------------------
-- Cliente
create table pdv.customers (
  id                      bigint generated always as identity primary key,
  code                    text    not null,
  person_type             text    not null default 'individual',
  legal_name              text    not null,
  trade_name              text,
  tax_id                  text,
  state_registration      text,
  email                   text,
  status                  text    not null default 'active',
  credit_limit            numeric(14,2) not null default 0,
  credit_status           text    not null default 'released',
  cash_discount_percent   numeric(7,4)  not null default 0,
  term_discount_percent   numeric(7,4)  not null default 0,
  default_term_days       integer,
  default_installments    integer,
  receipt_preference      text,
  notes                   text,
  customer_since          date    not null default current_date,
  is_final_consumer       boolean not null default false,
  deleted_at              timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint customers_code_key unique (code),
  constraint customers_code_check check (code ~ '^\d+-\d+$'),
  constraint customers_person_type_check check (person_type in ('individual', 'company')),
  constraint customers_tax_id_check check (
    tax_id is null
    or (person_type = 'individual' and tax_id ~ '^\d{11}$')
    or (person_type = 'company' and tax_id ~ '^\d{14}$')),
  constraint customers_status_check check (status in ('active', 'inactive')),
  constraint customers_credit_limit_check check (credit_limit >= 0),
  constraint customers_credit_status_check check (credit_status in ('released', 'negative', 'blocked', 'inactive')),
  constraint customers_cash_discount_check check (cash_discount_percent between 0 and 100),
  constraint customers_term_discount_check check (term_discount_percent between 0 and 100),
  constraint customers_default_term_days_check check (default_term_days >= 0),
  constraint customers_default_installments_check check (default_installments > 0),
  constraint customers_receipt_preference_check check (receipt_preference in ('email'))
);
comment on table pdv.customers is 'Clientes. Rotas /cliente/documento, /cliente/telefone, /cliente/consultar, /venda/cliente/atualizar, crédito em /venda/formapagto/credito/verificar.';
comment on column pdv.customers.code is 'Código no formato "N-NNNN" (ex.: 9-9999 = CONSUMIDOR). API: codigo_cliente / codigoCliente / STR_CodigoCliente / str_codigocliente.';
comment on column pdv.customers.person_type is 'API: fisico_juridico "F" (individual) / "J" (company); tipo_docto CPF/CNPJ.';
comment on column pdv.customers.legal_name is 'API: razao_nome / nome_cliente / nome / NomeCliente.';
comment on column pdv.customers.trade_name is 'API: fantasia_conjunta.';
comment on column pdv.customers.tax_id is 'CPF (11) ou CNPJ (14), só dígitos. API: documento / cnpj_cpf.';
comment on column pdv.customers.state_registration is 'API: ie_rg.';
comment on column pdv.customers.status is 'API: ativo_inativo ("ATIVO"/"INATIVO") e status_cliente.';
comment on column pdv.customers.credit_limit is 'Limite de crédito. API: credito.';
comment on column pdv.customers.credit_status is 'API: status_credito L (released) / N (negative) / B (blocked) / I (inactive).';
comment on column pdv.customers.cash_discount_percent is 'API: deconto_a_vista (grafia do legado).';
comment on column pdv.customers.term_discount_percent is 'API: deconto_a_prazo.';
comment on column pdv.customers.default_term_days is 'Prazo padrão do cliente (sobrepõe o da forma em /venda/formapagto/prazo).';
comment on column pdv.customers.receipt_preference is 'API: preferencia / STR_PreferenciaCliente ''E'' = email.';
comment on column pdv.customers.customer_since is 'API: cliente_desde.';
comment on column pdv.customers.is_final_consumer is 'Cliente genérico CONSUMIDOR (9-9999), padrão de toda venda nova.';
create unique index customers_single_final_consumer_idx on pdv.customers ((true)) where is_final_consumer;
create index customers_tax_id_idx on pdv.customers (tax_id) where deleted_at is null;
create index customers_legal_name_trgm_idx on pdv.customers using gin (legal_name pdv.gin_trgm_ops);
create index customers_trade_name_trgm_idx on pdv.customers using gin (trade_name pdv.gin_trgm_ops);

create table pdv.customer_phones (
  id           bigint generated always as identity primary key,
  customer_id  bigint   not null references pdv.customers (id) on delete cascade,
  position     smallint not null,
  phone        text     not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint customer_phones_customer_position_key unique (customer_id, position),
  constraint customer_phones_position_check check (position between 1 and 9),
  constraint customer_phones_phone_check check (phone ~ '^\d{10,11}$')
);
comment on table pdv.customer_phones is 'Telefones do cliente (só dígitos com DDD). position 1..3 = fone1..fone3 do /cliente/consultar. Busca do delivery: /cliente/telefone.';
create index customer_phones_phone_idx on pdv.customer_phones (phone);

create table pdv.customer_addresses (
  id              bigint generated always as identity primary key,
  customer_id     bigint not null references pdv.customers (id) on delete cascade,
  street          text   not null,
  street_number   text,
  complement      text,
  district        text,
  city_code       integer not null references pdv.cities (ibge_code),
  zip_code        char(8),
  phone           text,
  reference       text,
  is_default      boolean not null default false,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint customer_addresses_zip_code_check check (zip_code ~ '^\d{8}$'),
  constraint customer_addresses_phone_check check (phone ~ '^\d{10,11}$')
);
comment on table pdv.customer_addresses is 'Endereços do cliente (N por cliente — delivery cria/edita/insere outro). API: endereco, numero/end_numero, bairro, complemento, cep, codigo_cidade, cidade, estado.';
comment on column pdv.customer_addresses.phone is 'Telefone usado no delivery para este endereço (busca de /cliente/telefone também olha aqui).';
create index customer_addresses_customer_idx on pdv.customer_addresses (customer_id) where deleted_at is null;
create index customer_addresses_phone_idx on pdv.customer_addresses (phone) where deleted_at is null;
create unique index customer_addresses_one_default_idx on pdv.customer_addresses (customer_id) where is_default and deleted_at is null;

-- Conta bancária do cliente (cheque)
create table pdv.customer_bank_accounts (
  id                    bigint generated always as identity primary key,
  account_code          text   not null,
  customer_id           bigint not null references pdv.customers (id) on delete cascade,
  bank_code             char(3) not null references pdv.banks (code),
  branch                text   not null,
  branch_check_digit    text,
  account               text   not null,
  account_check_digit   text,
  clearing_code         char(3) not null default '018',
  c1                    text,
  deleted_at            timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint customer_bank_accounts_account_code_key unique (account_code),
  constraint customer_bank_accounts_clearing_code_check check (clearing_code ~ '^\d{3}$')
);
comment on table pdv.customer_bank_accounts is 'Contas de cheque do cliente. Rotas GET /cliente/contasbancarias, POST /cliente/contabancaria/delete; criadas/alteradas pelo cheque em /venda/formapagto/add (StatusConta INSERT/UPDATE).';
comment on column pdv.customer_bank_accounts.id is 'API: codigo_contabanco.';
comment on column pdv.customer_bank_accounts.account_code is 'Chave textual da conta. API: str_codigoconta / STR_CODIGOCONTA / banco.CodigoConta.';
comment on column pdv.customer_bank_accounts.branch is 'API: str_agencia; branch_check_digit = str_agencia_digito.';
comment on column pdv.customer_bank_accounts.account is 'API: str_conta; account_check_digit = str_conta_digito.';
comment on column pdv.customer_bank_accounts.clearing_code is 'Câmara de compensação. API: str_comp (padrão "018").';
comment on column pdv.customer_bank_accounts.c1 is 'Dígito C1 do cheque (módulo 11, calculado no front). API: str_c1.';
comment on column pdv.customer_bank_accounts.deleted_at is 'Exclusão lógica pelo /cliente/contabancaria/delete (cheques antigos continuam apontando para a conta).';
create index customer_bank_accounts_customer_idx on pdv.customer_bank_accounts (customer_id) where deleted_at is null;
create sequence pdv.customer_bank_account_code_seq;
comment on sequence pdv.customer_bank_account_code_seq is 'Gera customer_bank_accounts.account_code das contas novas (lpad(nextval, 6, ''0'')).';

-- Conta bancária da empresa
create table pdv.company_bank_accounts (
  id                    bigint generated always as identity primary key,
  code                  integer not null,
  store_id              bigint  not null references pdv.stores (id),
  bank_code             char(3) not null references pdv.banks (code),
  branch                text    not null,
  account               text    not null,
  account_check_digit   text,
  description           text    not null,
  is_active             boolean not null default true,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint company_bank_accounts_code_key unique (code)
);
comment on table pdv.company_bank_accounts is 'Contas da empresa (destino de depósito/boleto e conta de crédito da adquirente). Rota GET /contas_bancarias (codigo_contabanco, descricao_completa).';
comment on column pdv.company_bank_accounts.code is 'API: codigo_contabanco / CodContaBancaria / n_codigocontabanco.';
comment on column pdv.company_bank_accounts.description is 'Apelido; descricao_completa = banco + agência + conta + apelido, montada na consulta.';

-- ---------------------------------------------------------------------------------------------
-- Cartão: adquirente, bandeira, plano (DCP)
create table pdv.card_acquirers (
  id          bigint generated always as identity primary key,
  code        text    not null,
  name        text    not null,
  tax_id      char(14),
  is_default  boolean not null default false,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint card_acquirers_code_key unique (code),
  constraint card_acquirers_tax_id_check check (tax_id ~ '^\d{14}$')
);
comment on table pdv.card_acquirers is 'Adquirentes de cartão. Rota GET /adquirentecartao (str_id, str_adquirente, str_padrao).';
comment on column pdv.card_acquirers.code is 'API: str_id / IDAdquirente (string).';
comment on column pdv.card_acquirers.is_default is 'API: str_padrao "S" — pré-selecionada no CartaoPOSDialog.';
create unique index card_acquirers_single_default_idx on pdv.card_acquirers ((true)) where is_default;

create table pdv.card_brands (
  id           bigint generated always as identity primary key,
  acquirer_id  bigint  not null references pdv.card_acquirers (id),
  code         integer not null,
  name         text    not null,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint card_brands_acquirer_code_key unique (acquirer_id, code)
);
comment on table pdv.card_brands is 'Bandeiras (operadoras) por adquirente. Rota GET /operadoracartao?str_id= (n_codigoopcartao como string, str_descricao).';
comment on column pdv.card_brands.code is 'API: n_codigoopcartao / CodigoOpCartao.';

create table pdv.card_plans (
  id                        bigint generated always as identity primary key,
  card_brand_id             bigint   not null references pdv.card_brands (id),
  dcp_type                  smallint not null,
  installments              smallint not null default 1,
  fee_percent               numeric(7,4) not null default 0,
  settlement_calc_type      smallint not null default 1,
  settlement_days           integer  not null default 30,
  company_bank_account_id   bigint references pdv.company_bank_accounts (id),
  is_active                 boolean  not null default true,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  constraint card_plans_brand_dcp_installments_key unique (card_brand_id, dcp_type, installments),
  constraint card_plans_dcp_type_check check (dcp_type between 1 and 4),
  constraint card_plans_installments_check check (installments between 1 and 99),
  constraint card_plans_fee_percent_check check (fee_percent between 0 and 100),
  constraint card_plans_settlement_days_check check (settlement_days >= 0)
);
comment on table pdv.card_plans is 'Plano de recebimento (DCP) por bandeira. Rota GET /planocartao?n_codigoopcartao=&str_id= (tudo string na API). Uma linha por número de parcelas.';
comment on column pdv.card_plans.dcp_type is '1 débito, 2 crédito à vista, 3 parcelado loja, 4 parcelado ADM. API: n_codigodcp / CodigoDCP; str_descricaodcp derivado.';
comment on column pdv.card_plans.installments is 'API: n_parcela.';
comment on column pdv.card_plans.fee_percent is 'Taxa MDR. API: n_tarifa.';
comment on column pdv.card_plans.settlement_calc_type is 'API: n_tipo_calculo_d_pgto (regra de cálculo da data de pagamento).';
comment on column pdv.card_plans.settlement_days is 'API: n_dias_pagto.';
comment on column pdv.card_plans.company_bank_account_id is 'Conta de crédito da adquirente. API: n_codigocontabanco.';

-- ---------------------------------------------------------------------------------------------
-- Forma de pagamento
create table pdv.payment_methods (
  id                           bigint generated always as identity primary key,
  code                         integer not null,
  name                         text    not null,
  kind                         text    not null,
  allows_change                boolean not null default false,
  requires_customer            boolean not null default false,
  requires_bank_account        boolean not null default false,
  locks_installments           boolean not null default false,
  default_term_days            integer not null default 0,
  default_installments         integer not null default 1,
  max_installments             integer not null default 1,
  card_entry_mode              text,
  nfce_payment_type_code       char(2) references pdv.nfce_payment_types (code),
  records_as_method_id         bigint  references pdv.payment_methods (id),
  is_virtual                   boolean not null default false,
  show_on_pos                  boolean not null default true,
  default_sort_order           integer not null default 999,
  is_active                    boolean not null default true,
  created_at                   timestamptz not null default now(),
  updated_at                   timestamptz not null default now(),
  constraint payment_methods_code_key unique (code),
  constraint payment_methods_kind_check check (kind in (
    'cash', 'check', 'third_party_check', 'bank_deposit', 'bank_slip', 'card', 'card_pos', 'card_tef',
    'special_coupon', 'store_credit', 'voucher', 'agreement', 'delivery', 'pix')),
  constraint payment_methods_virtual_code_check check (is_virtual = (code < 0)),
  constraint payment_methods_virtual_target_check check (not is_virtual or records_as_method_id is not null),
  constraint payment_methods_card_entry_mode_check check (card_entry_mode in ('pos', 'tef')),
  constraint payment_methods_default_term_days_check check (default_term_days >= 0),
  constraint payment_methods_installments_check check (default_installments >= 1 and max_installments >= default_installments)
);
comment on table pdv.payment_methods is 'Formas de pagamento. Rotas POST /formapagto/pdv, /venda/formapagto/prazo. Os códigos e as descrições "DINHEIRO" e "PIX" fazem parte do contrato com o front (entidades.md §9).';
comment on column pdv.payment_methods.code is 'API: codigoFormaPagto / N_Cod_FormaPagto / n_cod_forma_pagto. Códigos negativos são virtuais: -1 Cartão POS e -2 Cartão TEF (o front legado converte para 601/602; a API aceita os dois e grava -1/-2 — decisoes.md item 11).';
comment on column pdv.payment_methods.name is 'API: descricao / STR_DescFormaPagto.';
comment on column pdv.payment_methods.kind is 'Comportamento da forma, para a API não depender de número mágico.';
comment on column pdv.payment_methods.allows_change is 'API: permitir_troco "S"/"N".';
comment on column pdv.payment_methods.requires_customer is 'API: ativa_cliente_venda "S" — cliente não pode ser o CONSUMIDOR 9-9999.';
comment on column pdv.payment_methods.requires_bank_account is 'Exige conta da empresa (forma 4 no front).';
comment on column pdv.payment_methods.locks_installments is 'API: ativa_forma_cad (trava entrada e nº de parcelas no cadastro). Significado [confirmar], decisoes.md item 11.';
comment on column pdv.payment_methods.default_term_days is 'API: data.prazo de /venda/formapagto/prazo.';
comment on column pdv.payment_methods.default_installments is 'API: data.qtde_parcelas de /venda/formapagto/prazo.';
comment on column pdv.payment_methods.card_entry_mode is 'API: tef_pos (1 = pos, 0 = tef) da forma.';
comment on column pdv.payment_methods.nfce_payment_type_code is 'tPag padrão desta forma na NFC-e (cartão decide 03/04 pelo DCP; cupom especial usa o tPag escolhido no lançamento).';
comment on column pdv.payment_methods.records_as_method_id is 'Para as formas virtuais: forma real com que o lançamento é gravado (-1/-2 => 6 CARTÃO; o front reconhece cartão por código 6 ou pela palavra "cartão").';
comment on column pdv.payment_methods.show_on_pos is 'Aparece na lista do /formapagto/pdv (a forma 6 CARTÃO só existe para gravar lançamentos).';
comment on column pdv.payment_methods.default_sort_order is 'Ordem padrão (API: ordem) quando não há preferência gravada.';

-- Preferências de exibição das formas de pagamento
create table pdv.payment_method_preferences (
  id                  bigint generated always as identity primary key,
  terminal_id         bigint references pdv.terminals (id) on delete cascade,
  operator_id         bigint references pdv.operators (id) on delete cascade,
  payment_method_id   bigint not null references pdv.payment_methods (id) on delete cascade,
  is_favorite         boolean not null default false,
  is_hidden           boolean not null default false,
  sort_order          integer not null default 999,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint payment_method_preferences_scope_key unique nulls not distinct (terminal_id, operator_id, payment_method_id),
  constraint payment_method_preferences_exclusive_check check (not (is_favorite and is_hidden))
);
comment on table pdv.payment_method_preferences is 'Favorito/escondido/ordem das formas no Checkout. Rotas /preferencias/formapagto e /preferencias/formapagto/restaurar-padrao (apaga as linhas do escopo). O front manda codigoTerminal/codigoOperador = 0: a API resolve o escopo pela sessão (terminal do token; operator_id nulo = vale para todos os operadores do terminal).';
comment on column pdv.payment_method_preferences.is_favorite is 'API: favorito "S"/"N". Exclusivo com is_hidden.';
comment on column pdv.payment_method_preferences.is_hidden is 'API: escondido "S"/"N".';
comment on column pdv.payment_method_preferences.sort_order is 'API: ordem (999 = sem ordem).';

select pdv.attach_updated_at_triggers();
