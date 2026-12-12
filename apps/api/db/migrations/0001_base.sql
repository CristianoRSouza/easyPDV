-- 0001 — Base do schema pdv: extensões, função genérica de updated_at e tabelas de referência
-- (UF, cidade, NCM, unidade, banco, meio de pagamento fiscal, nível de acesso, operação protegida).
-- O schema `pdv` é criado pelo scripts/migrate.mjs antes desta migração.
-- Nada aqui lê ou escreve no schema `public` (que pertence a outro sistema). A única dependência
-- é a extensão pgcrypto, que o Postgres instala no `public` por padrão (crypt/gen_salt).

create extension if not exists pgcrypto;
-- pg_trgm fica dentro do schema pdv para não acrescentar nada ao public do EasyFood Manager.
create extension if not exists pg_trgm with schema pdv;

-- ---------------------------------------------------------------------------------------------
-- Gatilho genérico: mantém updated_at em todo UPDATE.
create or replace function pdv.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
comment on function pdv.set_updated_at() is 'Gatilho genérico BEFORE UPDATE: grava now() em updated_at.';

-- Cria o gatilho set_updated_at em toda tabela do schema pdv que tenha a coluna updated_at e ainda
-- não tenha o gatilho. Cada migração chama esta função no fim, depois de criar as suas tabelas.
create or replace function pdv.attach_updated_at_triggers() returns void
language plpgsql as $$
declare
  t record;
begin
  for t in
    select c.table_name
      from information_schema.columns c
      join information_schema.tables tb
        on tb.table_schema = c.table_schema and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
     where c.table_schema = 'pdv' and c.column_name = 'updated_at'
       and not exists (
         select 1 from pg_trigger g
           join pg_class k on k.oid = g.tgrelid
           join pg_namespace n on n.oid = k.relnamespace
          where n.nspname = 'pdv' and k.relname = c.table_name and g.tgname = 'trg_' || c.table_name || '_updated_at')
  loop
    execute format('create trigger %I before update on pdv.%I for each row execute function pdv.set_updated_at()',
                   'trg_' || t.table_name || '_updated_at', t.table_name);
  end loop;
end;
$$;
comment on function pdv.attach_updated_at_triggers() is 'Liga pdv.set_updated_at() às tabelas do schema pdv que têm updated_at e ainda não têm o gatilho.';

-- ---------------------------------------------------------------------------------------------
-- UF
create table pdv.states (
  ibge_code     smallint primary key,
  abbreviation  char(2)  not null,
  name          text     not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint states_abbreviation_key unique (abbreviation),
  constraint states_abbreviation_check check (abbreviation ~ '^[A-Z]{2}$')
);
comment on table pdv.states is 'Unidades federativas. Rota GET /cbs/uf (codigo, sigla, nome). FB: tabela de UF do módulo CBS (inferido).';
comment on column pdv.states.ibge_code is 'Código IBGE da UF (2 dígitos). API: codigo.';
comment on column pdv.states.abbreviation is 'Sigla (SP, RJ...). API: sigla — é o value usado pelo front.';

-- Cidade
create table pdv.cities (
  ibge_code   integer primary key,
  state_code  smallint not null references pdv.states (ibge_code),
  name        text     not null,
  zip_code    char(8),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint cities_ibge_code_check check (ibge_code between 1000000 and 9999999),
  constraint cities_zip_code_check check (zip_code ~ '^\d{8}$')
);
comment on table pdv.cities is 'Municípios com código IBGE. Rota GET /cidade?uf= (str_codigocidade, str_estado, str_cidade, str_cep).';
comment on column pdv.cities.ibge_code is 'Código IBGE de 7 dígitos. API: str_codigocidade / codigo_cidade / codigocidade (string).';
comment on column pdv.cities.name is 'Nome em MAIÚSCULAS sem acento, como no legado ("SAO PAULO"). O front da NFC-e casa cidade por igualdade exata de nome entre /cidade, /loja/pdv e /cliente/documento — por isso o nome mora só aqui e as outras tabelas apontam para cá.';
comment on column pdv.cities.zip_code is 'CEP genérico do município (str_cep; o front não lê).';
create index cities_state_code_name_idx on pdv.cities (state_code, name);

-- NCM
create table pdv.ncm_codes (
  code         char(8) primary key,
  description  text    not null,
  valid_from   date,
  valid_until  date,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint ncm_codes_code_check check (code ~ '^\d{8}$'),
  constraint ncm_codes_validity_check check (valid_until is null or valid_from is null or valid_until >= valid_from)
);
comment on table pdv.ncm_codes is 'Tabela fiscal de NCM. Rotas /nfce/validar-ncm e /nfce/validar-ncm-cadastro (existe_no_cadastro, ativo, vigencia_fim). Um NCM é válido quando is_active e (valid_until is null ou valid_until >= hoje).';
comment on column pdv.ncm_codes.code is 'NCM com 8 dígitos, sem máscara. API: ncm_informado; ncm_formatado = 9999.99.99.';
comment on column pdv.ncm_codes.valid_until is 'Fim de vigência. API: vigencia_fim.';

-- Unidade
create table pdv.units (
  id             bigint generated always as identity primary key,
  code           integer not null,
  symbol         text    not null,
  description    text    not null,
  is_fractional  boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint units_code_key unique (code),
  constraint units_symbol_key unique (symbol)
);
comment on table pdv.units is 'Unidades de medida. FB: TBL_UNIDADE.';
comment on column pdv.units.code is 'FB: TBL_UNIDADE.N_CODIGOUNIDADE.';
comment on column pdv.units.symbol is 'FB: TBL_UNIDADE.STR_UNIDADE. API: unidade em /produtos/pdv (UN, KG...).';
comment on column pdv.units.is_fractional is 'Aceita quantidade fracionária (KG da balança).';

-- Banco (FEBRABAN)
create table pdv.banks (
  code        char(3) primary key,
  name        text not null,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint banks_code_check check (code ~ '^\d{3}$')
);
comment on table pdv.banks is 'Bancos (código FEBRABAN). Rota GET /bancos (str_codigobanco, str_nomebanco).';

-- Meio de pagamento fiscal da NFC-e (tPag)
create table pdv.nfce_payment_types (
  code        char(2) primary key,
  name        text not null,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint nfce_payment_types_code_check check (code ~ '^\d{2}$')
);
comment on table pdv.nfce_payment_types is 'Meios de pagamento da NFC-e (tPag do leiaute SEFAZ). Rota GET /nfce/formapagto (str_codigo_formapgto, str_formapgto); usados pelo cupom especial (forma 7).';

-- Nível de acesso
create table pdv.access_levels (
  id                     bigint generated always as identity primary key,
  code                   integer not null,
  description            text    not null,
  rank                   integer not null,
  max_discount_percent   numeric(7,4),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint access_levels_code_key unique (code),
  constraint access_levels_rank_check check (rank >= 0),
  constraint access_levels_max_discount_check check (max_discount_percent between 0 and 100)
);
comment on table pdv.access_levels is 'Níveis de acesso dos operadores. API: codigo_nivel_acesso, str_descr_nivel_acesso (/operador/pedirsenha).';
comment on column pdv.access_levels.rank is 'Hierarquia: quem tem rank >= ao rank exigido pela operação pode liberar.';
comment on column pdv.access_levels.max_discount_percent is 'Teto de desconto geral sem liberação (null = sem teto). Regra nova da V2 (decisoes.md item 8).';

-- Operação protegida por senha
create table pdv.protected_operations (
  id                         bigint generated always as identity primary key,
  code                       integer not null,
  name                       text    not null,
  required_access_level_id   bigint  not null references pdv.access_levels (id),
  requires_password          boolean not null default true,
  double_release             boolean not null default false,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  constraint protected_operations_code_key unique (code)
);
comment on table pdv.protected_operations is 'Operações que exigem senha de liberação. API: codigo_operacao (26 = Liberação de Crédito), precisa_senha, ativaduplliberacao.';
comment on column pdv.protected_operations.double_release is 'Exige dois autorizadores diferentes (etapa 1 e 2). API: ativaduplliberacao "S"/"N".';

select pdv.attach_updated_at_triggers();
