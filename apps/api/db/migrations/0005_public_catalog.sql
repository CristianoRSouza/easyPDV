-- 0005 — O PDV passa a LER produtos, dados fiscais, unidades e emitente do schema `public`
-- (mantido pelo ecossistema EasyFood: Sync do ERP e EasyFood Manager). Ver docs/decisoes.md item 12
-- e docs/integracao-public-levantamento.md §2.1, §5 e §7.
--
-- Regras desta etapa:
--   * O PDV NUNCA grava em `public` (nenhum INSERT/UPDATE/DELETE). Só as views abaixo leem de lá.
--   * As views `pdv.catalog_products` e `pdv.store_profile` são o ÚNICO lugar do PDV com nomes de
--     colunas de `public`. Se a loja real tiver outro nome de coluna, ajuste SÓ aqui (numa migração
--     nova com `create or replace view`).
--   * Itens de venda e de comanda guardam o produto por SNAPSHOT + `product_public_id` sem FK: o
--     Sync pode apagar e recriar produtos em `public` a qualquer momento.
--   * `pdv.products`, `pdv.product_images` e `pdv.units` ficam ÓRFÃS (obsoletas), sem apagar dados.
--
-- Pré-requisito: `public.products`, `public.product_fiscal`, `public.units`,
-- `public.nfce_issuer_config` e `ecb_sync.site_identity` existem (na loja e no banco dev existem; no
-- banco de teste o `criar-banco-de-teste.mjs` aplica `db/test-support/public-stub.sql` antes).

-- ---------------------------------------------------------------------------------------------
-- Ajustes do PDV por produto de `public` (o que `public` não tem)
create table pdv.product_pos_settings (
  product_id   uuid primary key,
  hide_on_pos  boolean not null default false,
  is_service   boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
comment on table pdv.product_pos_settings is
  'Ajustes do PDV para um produto de public.products (opcional; sem linha = padrão). SEM FK para public de propósito: o Sync pode apagar/recriar o produto.';
comment on column pdv.product_pos_settings.product_id is 'public.products.id (uuid).';
comment on column pdv.product_pos_settings.hide_on_pos is 'Esconde da grade do PDV (substitui pdv.products.show_on_pos = false). O produto continua vendável pelo código.';
comment on column pdv.product_pos_settings.is_service is 'Serviço (desc_acre_*_serv) em vez de mercadoria. public não tem essa informação.';

-- ---------------------------------------------------------------------------------------------
-- Catálogo de produtos lido de public
create view pdv.catalog_products as
select distinct on (p.legacy_code)
       p.id                                                       as public_id,
       p.legacy_code                                              as code,
       p.description::text                                        as name,
       p.sale_price                                               as price,
       nullif(btrim(p.barcode), '')                               as barcode,
       u.legacy_code                                              as unit_code,
       coalesce(nullif(upper(btrim(u.short_description)), ''), 'UN')::text as unit_symbol,
       coalesce(u.is_fractional, false)                           as is_fractional,
       coalesce(u.is_fractional, false)                           as is_weighable,
       -- NCM/CEST/CFOP só com dígitos; fora do tamanho vira nulo (o /nfce/validar-ncm acusa).
       case when regexp_replace(coalesce(f.ncm, ''), '\D', '', 'g') ~ '^\d{8}$'
            then regexp_replace(f.ncm, '\D', '', 'g') end          as ncm,
       case when regexp_replace(coalesce(f.cest, ''), '\D', '', 'g') ~ '^\d{7}$'
            then regexp_replace(f.cest, '\D', '', 'g') end         as cest,
       case when regexp_replace(coalesce(f.cfop, ''), '\D', '', 'g') ~ '^\d{4}$'
            then regexp_replace(f.cfop, '\D', '', 'g') else '5102' end as cfop,
       case when f.icms_origin between 0 and 8 then f.icms_origin else 0 end::smallint as tax_origin,
       coalesce(s.is_service, false)                              as is_service,
       p.is_active,
       (p.is_active and not coalesce(s.hide_on_pos, false))       as show_on_pos,
       nullif(btrim(p.image_url), '')                             as image_url,
       (f.product_id is not null)                                 as has_fiscal
  from public.products p
  left join public.units u on u.id = p.unit_id
  left join public.product_fiscal f on f.product_id = p.id
  left join pdv.product_pos_settings s on s.product_id = p.id
 where p.legacy_code is not null
 order by p.legacy_code, p.is_active desc, p.updated_at desc, p.id;

comment on view pdv.catalog_products is
  'Catálogo do PDV lido de public.products + product_fiscal + units (+ pdv.product_pos_settings). ÚNICO ponto do PDV com nomes de colunas de public: '
  'na loja real o código do produto pode estar em products.legacy_id (N_CODIGOPRODUTO do Firebird) e a unidade em products.unit_code '
  '(docs/integracao-public-levantamento.md §2.1) — ajuste AQUI, numa migração nova. Um registro por code (duplicados: o ativo mais recente).';
comment on column pdv.catalog_products.public_id is 'public.products.id — gravado no item como product_public_id (sem FK).';
comment on column pdv.catalog_products.code is 'public.products.legacy_code (dev). Na loja real pode ser legacy_id. API: codigoProduto / n_codigoproduto.';
comment on column pdv.catalog_products.cfop is 'product_fiscal.cfop; sem fiscal ou inválido = 5102.';
comment on column pdv.catalog_products.show_on_pos is 'is_active e não escondido em pdv.product_pos_settings. Inativo não aparece e não vende.';

-- ---------------------------------------------------------------------------------------------
-- Emitente / dados cadastrais da loja lidos de public
create view pdv.store_profile as
select i.id                                                         as issuer_id,
       i.company_name::text                                         as legal_name,
       nullif(btrim(i.trade_name), '')::text                        as trade_name,
       regexp_replace(coalesce(i.cnpj, ''), '\D', '', 'g')          as tax_id,
       nullif(btrim(i.state_registration), '')::text                as state_registration,
       i.tax_regime_code                                            as crt,
       nullif(btrim(i.street), '')::text                            as street,
       nullif(btrim(i.number), '')::text                            as street_number,
       nullif(btrim(i.complement), '')::text                        as complement,
       nullif(btrim(i.neighborhood), '')::text                      as district,
       case when i.municipality_code ~ '^\d{7}$' then i.municipality_code::integer end as city_code,
       coalesce(c.name, nullif(btrim(i.municipality_name), ''))::text as city_name,
       st.abbreviation::text                                        as state_abbreviation,
       st.ibge_code                                                 as state_code,
       nullif(regexp_replace(coalesce(i.zip_code, ''), '\D', '', 'g'), '') as zip_code,
       nullif(btrim(i.phone), '')::text                             as phone,
       case i.environment when 1 then 'production' else 'homologation' end as nfce_environment,
       i.nfce_serie                                                 as nfce_series,
       coalesce(i.companyid_easyerp, si.company_id)                 as company_id,
       coalesce(i.storeid_easyerp, si.store_id)                     as store_id
  from public.nfce_issuer_config i
  left join ecb_sync.site_identity si on si.id = 1
  left join pdv.cities c on i.municipality_code ~ '^\d{7}$' and c.ibge_code = i.municipality_code::integer
  left join lateral (
    select s.abbreviation, s.ibge_code
      from pdv.states s
     where s.ibge_code = c.state_code
        or (i.municipality_code ~ '^\d{7}$' and s.ibge_code = left(i.municipality_code, 2)::integer)
        or s.abbreviation = upper(btrim(i.uf))
     order by (s.ibge_code = c.state_code) desc nulls last, (s.abbreviation = upper(btrim(i.uf))) desc
     limit 1
  ) st on true
 where i.is_active
 order by i.updated_at desc, i.id
 limit 1;

comment on view pdv.store_profile is
  'Emitente ativo (public.nfce_issuer_config.is_active) + tenant (companyid_easyerp/storeid_easyerp ou ecb_sync.site_identity). '
  'Razão social, CNPJ, IE, CRT, endereço e ambiente da NFC-e/cabeçalho saem daqui; pdv.stores fica só como âncora das FKs. '
  'Sem linha = loja sem emitente ativo (a API responde erro PT-BR). ÚNICO ponto do PDV com nomes de colunas do emitente em public.';

-- ---------------------------------------------------------------------------------------------
-- Itens de venda: snapshot completo do produto, sem FK para cadastro
alter table pdv.sale_items drop constraint sale_items_product_id_fkey;
alter table pdv.sale_items alter column product_id drop not null;
alter table pdv.sale_items
  add column product_public_id    uuid,
  add column product_catalog_code integer,
  add column cfop                 char(4),
  add column cest                 char(7),
  add column tax_origin           smallint,
  add column is_fractional        boolean not null default false,
  add constraint sale_items_cfop_check check (cfop ~ '^\d{4}$'),
  add constraint sale_items_cest_check check (cest ~ '^\d{7}$'),
  add constraint sale_items_tax_origin_check check (tax_origin between 0 and 8);
comment on column pdv.sale_items.product_id is 'OBSOLETO (pdv.products). Vendas novas deixam nulo; use product_public_id/product_catalog_code.';
comment on column pdv.sale_items.product_public_id is 'public.products.id no momento da venda. SEM FK: o Sync pode apagar/recriar o produto.';
comment on column pdv.sale_items.product_catalog_code is 'Snapshot do código do produto (pdv.catalog_products.code). API: n_codigoproduto.';
comment on column pdv.sale_items.cfop is 'Snapshot do CFOP (vai na NFC-e).';
comment on column pdv.sale_items.cest is 'Snapshot do CEST.';
comment on column pdv.sale_items.tax_origin is 'Snapshot da origem da mercadoria (0..8).';
comment on column pdv.sale_items.is_fractional is 'Snapshot: a unidade aceita quantidade fracionada (balança).';
comment on column pdv.sale_items.ncm is 'Snapshot fiscal do NCM. /nfce/corrigir-ncm corrige SÓ este snapshot (o cadastro é do ERP).';

-- Vendas antigas (pdv.products): completa o snapshot a partir do cadastro antigo.
update pdv.sale_items si
   set product_catalog_code = p.code, cfop = p.cfop, cest = p.cest, tax_origin = p.tax_origin,
       is_fractional = (u.is_fractional or p.is_weighable)
  from pdv.products p join pdv.units u on u.id = p.unit_id
 where p.id = si.product_id;

-- ---------------------------------------------------------------------------------------------
-- Itens de comanda: idem
alter table pdv.tab_items drop constraint tab_items_product_id_fkey;
alter table pdv.tab_items alter column product_id drop not null;
alter table pdv.tab_items
  add column product_public_id    uuid,
  add column product_catalog_code integer,
  add column unit_symbol          text;
comment on column pdv.tab_items.product_id is 'OBSOLETO (pdv.products). Itens novos deixam nulo.';
comment on column pdv.tab_items.product_public_id is 'public.products.id no lançamento. SEM FK.';
comment on column pdv.tab_items.product_catalog_code is 'Snapshot do código do produto (pdv.catalog_products.code).';
comment on column pdv.tab_items.unit_symbol is 'Snapshot da unidade (UN, KG...).';

update pdv.tab_items ti
   set product_catalog_code = p.code, unit_symbol = u.symbol
  from pdv.products p join pdv.units u on u.id = p.unit_id
 where p.id = ti.product_id;

-- ---------------------------------------------------------------------------------------------
-- Tabelas antigas: ficam, sem uso pela API
comment on table pdv.products is 'OBSOLETA desde a migração 0005: o catálogo vem de public (pdv.catalog_products). Mantida só com os dados antigos.';
comment on table pdv.product_images is 'OBSOLETA desde a migração 0005: a foto vem de public.products.image_url (pdv.catalog_products.image_url).';
comment on table pdv.units is 'OBSOLETA desde a migração 0005: a unidade vem de public.units (pdv.catalog_products.unit_symbol).';
comment on column pdv.stores.legal_name is 'OBSOLETO para exibição/NFC-e desde a 0005: vale pdv.store_profile (emitente ativo de public). pdv.stores segue como âncora das FKs.';

select pdv.attach_updated_at_triggers();
