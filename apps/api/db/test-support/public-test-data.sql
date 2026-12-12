-- DADOS de `public` / `ecb_sync` SÓ PARA O BANCO DE TESTE (easypdv_test). Idempotente.
--
-- Aplicado por `scripts/criar-banco-de-teste.mjs` DEPOIS das migrações e ANTES dos seeds (o seed
-- 0004 usa estes produtos). NUNCA rode no banco dev nem numa loja: lá `public` é do EasyFood e o PDV
-- não grava nele. Ids determinísticos (md5 -> uuid) para o "on conflict do nothing".
--
-- Conteúdo:
--   * unidades UN/KG/LT/PC (+ CX inativa), como no dev;
--   * os 24 produtos do dev (101..124: 121/122 sem product_fiscal, 123/124 inativos);
--   * o catálogo antigo do seed 0002 (1001..7003), que os testes de venda/pagamento/TEF usam:
--     3004/3005 por KG, 4007 com NCM extinto, 7001 sem NCM, 7002 escondido no PDV
--     (pdv.product_pos_settings), 7003 inativo ("excluído");
--   * os produtos do módulo NFC-e (39001..39006);
--   * o emitente ativo (LANCHONETE SABOR DA ESQUINA, CNPJ 11222333000181) + um inativo e a site_identity.

do $$
begin
  if current_database() not like '%test%' then
    raise exception 'public-test-data.sql só roda em banco de teste (atual: %)', current_database();
  end if;
end $$;

insert into public.units (id, legacy_code, description, short_description, is_fractional, is_active) values
  (md5('pdv-test-unit-1')::uuid, 1, 'Unidade',    'UN', false, true),
  (md5('pdv-test-unit-2')::uuid, 2, 'Quilograma', 'KG', true,  true),
  (md5('pdv-test-unit-3')::uuid, 3, 'Litro',      'LT', true,  true),
  (md5('pdv-test-unit-4')::uuid, 4, 'Porção',     'PC', false, true),
  (md5('pdv-test-unit-5')::uuid, 5, 'Caixa',      'CX', false, false)
on conflict (id) do nothing;

create temporary table produtos_de_teste (
  code integer, name text, price numeric, barcode text, unit text, active boolean,
  ncm text, cfop text, cest text, has_fiscal boolean
) on commit drop;

insert into produtos_de_teste values
  -- 24 produtos do banco dev
    (101, 'X-Burger Clássico', 29.90, '7891000000001', 'UN', true, '21069090', '5102', NULL, true),
    (102, 'X-Salada', 31.90, '7891000000002', 'UN', true, '21069090', '5102', NULL, true),
    (103, 'X-Bacon Duplo', 38.50, '7891000000003', 'UN', true, '21069090', '5102', NULL, true),
    (104, 'Cheeseburger Kids', 21.00, '7891000000004', 'UN', true, '21069090', '5102', NULL, true),
    (105, 'Hambúrguer Vegetariano', 34.00, '7891000000005', 'UN', true, '21069090', '5102', NULL, true),
    (106, 'Batata Frita Média', 16.50, '7891000000006', 'PC', true, '21069090', '5102', NULL, true),
    (107, 'Batata Frita Grande', 22.00, '7891000000007', 'PC', true, '21069090', '5102', NULL, true),
    (108, 'Onion Rings', 18.90, '7891000000008', 'PC', true, '21069090', '5102', NULL, true),
    (109, 'Nuggets 10 unidades', 24.90, '7891000000009', 'PC', true, '21069090', '5102', NULL, true),
    (110, 'Refrigerante Lata 350ml', 7.50, '7891000000010', 'UN', true, '22021000', '5102', '0300700', true),
    (111, 'Suco Natural Laranja 500ml', 12.00, '7891000000011', 'UN', true, '22021000', '5102', '0300700', true),
    (112, 'Água Mineral 500ml', 4.50, '7891000000012', 'UN', true, '22021000', '5102', '0300700', true),
    (113, 'Chopp Pilsen 300ml', 13.90, '7891000000013', 'LT', true, '22021000', '5102', '0300700', true),
    (114, 'Milkshake Chocolate', 19.90, '7891000000014', 'UN', true, '21050010', '5102', NULL, true),
    (115, 'Milkshake Morango', 19.90, '7891000000015', 'UN', true, '21050010', '5102', NULL, true),
    (116, 'Sorvete Casquinha', 6.00, '7891000000016', 'UN', true, '21050010', '5102', NULL, true),
    (117, 'Brownie com Sorvete', 17.50, '7891000000017', 'UN', true, '21069090', '5102', NULL, true),
    (118, 'Salada Caesar', 27.00, '7891000000018', 'UN', true, '21069090', '5102', NULL, true),
    (119, 'Wrap de Frango', 26.50, '7891000000019', 'UN', true, '21069090', '5102', NULL, true),
    (120, 'Combo Família (4 lanches)', 109.90, '7891000000020', 'UN', true, '21069090', '5102', NULL, true),
    (121, 'Picanha no Pão', 44.90, '7891000000021', 'UN', true, NULL, NULL, NULL, false),
    (122, 'Café Expresso', 5.50, '7891000000022', 'UN', true, NULL, NULL, NULL, false),
    (123, 'Açaí 500g', 23.00, '7891000000023', 'KG', false, NULL, NULL, NULL, false),
    (124, 'Torta de Limão (fatia)', 11.00, '7891000000024', 'UN', false, NULL, NULL, NULL, false),
  -- catálogo antigo do seed 0002 (testes de venda, pagamento, TEF, catálogo)
    (1001, 'X-BURGUER', 18.90, '1001', 'UN', true, '21069090', '5102', null, true),
    (1002, 'X-SALADA', 21.90, '1002', 'UN', true, '21069090', '5102', null, true),
    (1003, 'X-BACON', 24.90, '1003', 'UN', true, '21069090', '5102', null, true),
    (1004, 'X-EGG', 22.90, '1004', 'UN', true, '21069090', '5102', null, true),
    (1005, 'X-TUDO', 29.90, '1005', 'UN', true, '21069090', '5102', null, true),
    (1006, 'MISTO QUENTE', 12.00, '1006', 'UN', true, '21069090', '5102', null, true),
    (1007, 'HOT DOG SIMPLES', 13.50, '1007', 'UN', true, '21069090', '5102', null, true),
    (1008, 'HOT DOG COMPLETO', 17.90, '1008', 'UN', true, '21069090', '5102', null, true),
    (1009, 'BAURU', 16.50, '1009', 'UN', true, '21069090', '5102', null, true),
    (1010, 'SANDUICHE NATURAL DE FRANGO', 15.90, '1010', 'UN', true, '21069090', '5102', null, true),
    (2001, 'PASTEL DE CARNE', 12.00, '2001', 'UN', true, '19022000', '5102', null, true),
    (2002, 'PASTEL DE QUEIJO', 12.00, '2002', 'UN', true, '19022000', '5102', null, true),
    (2003, 'PASTEL DE FRANGO COM CATUPIRY', 13.00, '2003', 'UN', true, '19022000', '5102', null, true),
    (2004, 'COXINHA DE FRANGO', 8.50, '2004', 'UN', true, '19059090', '5102', null, true),
    (2005, 'ESFIHA DE CARNE', 6.50, '2005', 'UN', true, '19059090', '5102', null, true),
    (2006, 'PAO DE QUEIJO', 5.00, '2006', 'UN', true, '19059090', '5102', null, true),
    (2007, 'ENROLADINHO DE SALSICHA', 7.50, '2007', 'UN', true, '19059090', '5102', null, true),
    (3001, 'PORCAO DE BATATA FRITA', 32.00, '3001', 'PC', true, '20052000', '5102', null, true),
    (3002, 'PORCAO DE CALABRESA ACEBOLADA', 38.00, '3002', 'PC', true, '16010000', '5102', null, true),
    (3003, 'PORCAO DE QUEIJO COALHO', 34.00, '3003', 'PC', true, '04069090', '5102', null, true),
    (3004, 'REFEICAO POR QUILO', 69.90, '3004', 'KG', true, '21069090', '5102', null, true),
    (3005, 'ACAI NA TIGELA POR QUILO', 59.90, '3005', 'KG', true, '20089900', '5102', null, true),
    (4001, 'REFRIGERANTE COLA LATA 350ML', 6.50, '7899999000015', 'UN', true, '22021000', '5102', null, true),
    (4002, 'REFRIGERANTE GUARANA LATA 350ML', 6.00, '7899999000022', 'UN', true, '22021000', '5102', null, true),
    (4003, 'REFRIGERANTE COLA 2L', 14.00, '7899999000039', 'UN', true, '22021000', '5102', null, true),
    (4004, 'AGUA MINERAL SEM GAS 500ML', 4.00, '7899999000046', 'UN', true, '22011000', '5102', null, true),
    (4005, 'AGUA MINERAL COM GAS 500ML', 4.50, '7899999000053', 'UN', true, '22011000', '5102', null, true),
    (4006, 'SUCO DE LARANJA NATURAL 500ML', 10.00, '4006', 'UN', true, '20091200', '5102', null, true),
    (4007, 'SUCO DE UVA CAIXA 1L', 12.90, '7899999000060', 'UN', true, '22029000', '5102', null, true),
    (4008, 'CHA GELADO LIMAO 450ML', 7.50, '7899999000077', 'UN', true, '22029900', '5102', null, true),
    (4009, 'ENERGETICO LATA 250ML', 11.00, '7899999000084', 'UN', true, '22029900', '5102', null, true),
    (4010, 'CERVEJA PILSEN LATA 350ML', 7.00, '7899999000091', 'UN', true, '22030000', '5102', null, true),
    (4011, 'CERVEJA LONG NECK 355ML', 10.00, '7899999000107', 'UN', true, '22030000', '5102', null, true),
    (5001, 'CAFE EXPRESSO', 6.00, '5001', 'UN', true, '21069090', '5102', null, true),
    (5002, 'CAPPUCCINO', 9.50, '5002', 'UN', true, '21069090', '5102', null, true),
    (5003, 'PINGADO', 5.50, '5003', 'UN', true, '21069090', '5102', null, true),
    (5004, 'CAFE TORRADO E MOIDO 500G', 24.90, '7899999000114', 'UN', true, '09012100', '5102', null, true),
    (6001, 'CHOCOLATE AO LEITE BARRA 90G', 7.90, '7899999000121', 'UN', true, '18063210', '5102', null, true),
    (6002, 'SORVETE CASQUINHA', 5.00, '6002', 'UN', true, '21050010', '5102', null, true),
    (6003, 'PICOLE DE FRUTA', 4.50, '7899999000138', 'UN', true, '21050010', '5102', null, true),
    (6004, 'PUDIM FATIA', 9.00, '6004', 'UN', true, '21069090', '5102', null, true),
    (6005, 'BOLO DE CENOURA FATIA', 8.00, '6005', 'UN', true, '19059090', '5102', null, true),
    (7001, 'MOLHO ESPECIAL ADICIONAL', 3.00, '7001', 'UN', true, null, '5102', null, true),
    (7002, 'COPO DESCARTAVEL', 0.50, '7002', 'UN', true, '21069090', '5102', null, true),
    (7003, 'SUCO DE LATA DESCONTINUADO', 5.50, '7899999000145', 'UN', false, '22029900', '5102', null, true),
  -- módulo NFC-e (fixtures-nfce.ts)
    (39001, 'X-TESTE NFCE', 29.90, '39001', 'UN', true, '21069090', '5102', null, true),
    (39002, 'SUCO TESTE NCM EXTINTO', 12.90, '39002', 'UN', true, '22029000', '5102', null, true),
    (39003, 'MOLHO TESTE SEM NCM', 3.00, '39003', 'UN', true, null, '5102', null, true),
    (39004, 'REFRI TESTE', 6.00, '39004', 'UN', true, '22021000', '5405', null, true),
    (39005, 'SUCO TESTE CORRIGIR NCM', 12.90, '39005', 'UN', true, '22029000', '5102', null, true),
    (39006, 'MOLHO TESTE CORRIGIR NCM', 3.00, '39006', 'UN', true, null, '5102', null, true);

insert into public.products (id, description, sale_price, barcode, is_active, unit_id, legacy_code)
select md5('pdv-test-product-' || t.code)::uuid, t.name, t.price, t.barcode, t.active, u.id, t.code
  from produtos_de_teste t
  join public.units u on u.short_description = t.unit
on conflict (id) do nothing;

insert into public.product_fiscal (product_id, ncm, cfop, cest, icms_origin)
select md5('pdv-test-product-' || t.code)::uuid, t.ncm, coalesce(t.cfop, '5102'), t.cest, 0
  from produtos_de_teste t
 where t.has_fiscal
on conflict (product_id) do nothing;

-- Uma foto por URL (o PDV devolve como fotoUrl; public não guarda bytes).
update public.products set image_url = 'http://127.0.0.1:3001/produtos/101.jpg'
 where id = md5('pdv-test-product-101')::uuid and image_url is null;

-- 7002 fica fora da grade do PDV (era show_on_pos = false no catálogo antigo).
insert into pdv.product_pos_settings (product_id, hide_on_pos)
values (md5('pdv-test-product-7002')::uuid, true)
on conflict (product_id) do nothing;

-- Emitente: o ativo é o mesmo da antiga pdv.stores código 1; o inativo prova o filtro is_active.
insert into public.nfce_issuer_config (id, cnpj, company_name, trade_name, state_registration, tax_regime_code, street,
                                       number, complement, neighborhood, municipality_code, municipality_name, uf,
                                       zip_code, phone, environment, nfce_serie, is_active, companyid_easyerp,
                                       storeid_easyerp, updated_at)
values
  (md5('pdv-test-issuer-ativo')::uuid, '11222333000181', 'LANCHONETE SABOR DA ESQUINA LTDA', 'SABOR DA ESQUINA',
   '110042490114', 1, 'AVENIDA PAULISTA', '1000', 'LOJA 2', 'BELA VISTA', '3550308', 'São Paulo', 'SP', '01310100',
   '1132851000', 2, 1, true, md5('pdv-test-company')::uuid, md5('pdv-test-store')::uuid, '2026-01-01'),
  (md5('pdv-test-issuer-inativo')::uuid, '98765432000110', 'FILIAL ANTIGA INATIVA LTDA', 'INATIVA', '987654321110', 1,
   'RUA VELHA', '1', null, 'CENTRO', '3304557', 'Rio de Janeiro', 'RJ', '20000000', null, 1, 9, false, null, null,
   '2026-06-01')
on conflict (id) do nothing;

insert into ecb_sync.site_identity (id, company_id, store_id)
values (1, md5('pdv-test-company')::uuid, md5('pdv-test-store')::uuid)
on conflict (id) do nothing;
