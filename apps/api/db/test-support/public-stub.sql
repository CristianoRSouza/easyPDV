-- STUB de `public` / `ecb_sync` SÓ PARA O BANCO DE TESTE (easypdv_test).
--
-- O banco de teste não tem as tabelas do ecossistema EasyFood, mas as views da migração 0005
-- (pdv.catalog_products, pdv.store_profile) dependem delas. Este arquivo recria só as tabelas que o
-- PDV lê, com as colunas e chaves do banco dev, gerado com:
--   docker exec easyfoodmanager-api-postgres pg_dump -U easyfood-user -d easyfood -s --no-owner --no-privileges \
--     -t public.units -t public.products -t public.product_fiscal -t public.nfce_issuer_config -t ecb_sync.site_identity
-- (gatilhos de outbox do Sync ficam de fora: o PDV não grava em public.)
--
-- NUNCA rode no banco dev nem numa loja: lá essas tabelas existem e pertencem ao EasyFood.
-- Quem aplica é `scripts/criar-banco-de-teste.mjs`, antes das migrações, e só se public.products não existir.

do $$
begin
  if current_database() not like '%test%' then
    raise exception 'public-stub.sql só roda em banco de teste (atual: %)', current_database();
  end if;
end $$;

create schema if not exists ecb_sync;

CREATE TABLE ecb_sync.site_identity (
    id integer NOT NULL,
    company_id uuid NOT NULL,
    store_id uuid NOT NULL
);

CREATE TABLE public.nfce_issuer_config (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    cnpj character varying(14),
    company_name character varying(60) NOT NULL,
    trade_name character varying(60),
    state_registration character varying(14),
    state_registration_st character varying(14),
    municipal_registration character varying(15),
    cnae character varying(7),
    tax_regime_code integer,
    pis_cofins_regime_code integer,
    street character varying(60),
    number character varying(60),
    complement character varying(60),
    neighborhood character varying(60),
    municipality_code character varying(7),
    municipality_name character varying(60),
    uf character varying(2),
    zip_code character varying(8),
    country_code character varying(4) DEFAULT '1058'::character varying,
    country_name character varying(60) DEFAULT 'BRASIL'::character varying,
    phone character varying(14),
    environment integer DEFAULT 2 NOT NULL,
    nfce_serie integer DEFAULT 1 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    notes text,
    legacy_loja_id integer,
    certificate_pfx_relative_path text,
    certificate_exported_at timestamp with time zone,
    certificate_series text,
    certificate_source_path text,
    certificate_password text,
    certificate_type integer,
    certificate_holder_name text,
    certificate_authority_name text,
    certificate_holder_cnpj character varying(14),
    certificate_valid_until timestamp with time zone,
    crypto_library_flag text,
    certificate_access_flag text,
    nfe_serie integer,
    nfce_security_code text,
    nfce_security_code_id text,
    inf_ad_fb_config_250 text,
    inf_ad_fb_config_251 text,
    tef_admin_http_base_url text,
    tef_admin_http_api_key text,
    companyid_easyerp uuid,
    storeid_easyerp uuid,
    aditum_tef_partner_token_encrypted text,
    aditum_tef_partner_token_kid text,
    aditum_tef_activation_code_encrypted text,
    aditum_tef_activation_code_kid text,
    apikey_easyerp_encrypted text,
    apikey_easyerp_kid text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.product_fiscal (
    product_id uuid NOT NULL,
    company_id uuid,
    store_id uuid,
    ncm character varying(8),
    cfop character varying(4) DEFAULT '5102'::character varying NOT NULL,
    fiscal_unit character varying(6) DEFAULT 'UN'::character varying NOT NULL,
    cest character varying(7),
    icms_origin smallint DEFAULT 0 NOT NULL,
    cst_icms character varying(3),
    csosn character varying(4) DEFAULT '400'::character varying,
    icms_aliquota numeric(10,2) DEFAULT 0 NOT NULL,
    aliquota_credito_sn numeric(10,2) DEFAULT 0 NOT NULL,
    cst_pis character varying(3) DEFAULT '07'::character varying NOT NULL,
    pis_aliquota numeric(10,2) DEFAULT 0 NOT NULL,
    cst_cofins character varying(3) DEFAULT '07'::character varying NOT NULL,
    cofins_aliquota numeric(10,2) DEFAULT 0 NOT NULL,
    origin_state character(2),
    reseller_flag character(1),
    icms_description character varying(200),
    tax_rule_description character varying(200),
    icms_aliquota_fe numeric(10,2),
    icms_st_aliquota numeric(10,2),
    icms_st_aliquota_fe numeric(10,2),
    icms_st_margin_value numeric(10,2),
    icms_reduction_percent numeric(10,2),
    icms_type character(1),
    pis_description character varying(200),
    pis_calculation_type character(1),
    pis_aliquota_value numeric(15,4),
    cofins_description character varying(200),
    cofins_calculation_type character(1),
    cofins_aliquota_value numeric(15,4),
    cfop_description character varying(200),
    cfop_entry_exit character(1),
    ipi_tax_situation character(2),
    tax_benefit_code character varying(10),
    ibscbs_tax_class_code character varying(20),
    aliquota_nacional numeric(10,4) DEFAULT 0 NOT NULL,
    aliquota_importado numeric(10,4) DEFAULT 0 NOT NULL,
    aliquota_estadual numeric(10,4) DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.products (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    description character varying(200) NOT NULL,
    sale_price numeric(10,2) NOT NULL,
    barcode character varying(50) NOT NULL,
    stock_quantity integer DEFAULT 0 NOT NULL,
    image_url text,
    image_updated_at timestamp with time zone,
    is_active boolean DEFAULT true NOT NULL,
    unit_id uuid,
    legacy_code integer,
    company_id uuid,
    store_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.units (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    legacy_code integer,
    description character varying(100) NOT NULL,
    short_description character varying(10) NOT NULL,
    is_fractional boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    company_id uuid,
    store_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY ecb_sync.site_identity
    ADD CONSTRAINT site_identity_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.nfce_issuer_config
    ADD CONSTRAINT nfce_issuer_config_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.product_fiscal
    ADD CONSTRAINT product_fiscal_pkey PRIMARY KEY (product_id);

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.units
    ADD CONSTRAINT units_pkey PRIMARY KEY (id);

CREATE INDEX idx_products_ativos ON public.products USING btree (description) WHERE (is_active = true);

ALTER TABLE ONLY public.product_fiscal
    ADD CONSTRAINT product_fiscal_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_unit_id_fkey FOREIGN KEY (unit_id) REFERENCES public.units(id) ON DELETE SET NULL;

