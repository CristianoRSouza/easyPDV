-- Seed 0002 — Dados de demonstração de uma lanchonete em São Paulo, para desenvolvimento e testes.
-- Senhas conhecidas (documentadas em docs/banco.md):
--   operador 1 MARIA OLIVEIRA   senha 1234 (OPERADOR)
--   operador 2 JOAO PEREIRA     senha 4321 (OPERADOR)
--   operador 5 CARLOS MENDES    senha 9999 (SUPERVISOR)
--   operador 9 PEDRO INATIVO    senha 0000 (inativo — testa o 403 "Usuário inativo")
-- Idempotente: as linhas com chave natural usam on conflict do nothing.
-- Não cria sessão de caixa nem venda: "caixa aberto" depende do dia, os testes abrem o seu.

-- ---------------------------------------------------------------------------------------------
-- Loja, certificado, terminais, TEF, numeração da NFC-e
insert into pdv.stores (code, legal_name, trade_name, tax_id, state_registration, street, street_number,
                        complement, district, city_code, zip_code, phone, is_local, nfce_environment)
values (1, 'LANCHONETE SABOR DA ESQUINA LTDA', 'SABOR DA ESQUINA', '11222333000181', '110042490114',
        'AVENIDA PAULISTA', '1000', 'LOJA 2', 'BELA VISTA', 3550308, '01310100', '1132851000', true, 'homologation')
on conflict do nothing;

insert into pdv.store_certificates (store_id, subject, serial_number, valid_from, valid_until, is_active, is_simulated)
select s.id, 'CN=LANCHONETE SABOR DA ESQUINA LTDA:11222333000181', 'SIMULADO-0001', '2026-01-15', '2027-12-31', true, true
  from pdv.stores s
 where s.code = 1
   and not exists (select 1 from pdv.store_certificates c where c.store_id = s.id);

insert into pdv.terminals (store_id, code, name, nfce_series)
select s.id, v.code, v.name, v.series
  from pdv.stores s,
       (values (7, 'CAIXA 01', 1), (8, 'CAIXA 02', 2), (9, 'BALCAO DELIVERY', 3)) as v (code, name, series)
 where s.code = 1
on conflict do nothing;

insert into pdv.tef_settings (store_id, terminal_id, solution_title, tef_model, access_token, activation_code,
                              application_name, application_version, contactless, approved_message,
                              declined_message, initialization_message, processing_message)
select s.id, null, 'Aditum TEF', 'ADITUM', 'SIMULADO-TOKEN-ADITUM-0001', 'SIMULADO-ACTIVATION-0001',
       'EasyPDV', '2.0.0', true, 'APROVADO', 'NEGADO', 'INICIALIZANDO...', 'PROCESSANDO...'
  from pdv.stores s
 where s.code = 1
on conflict do nothing;

insert into pdv.nfce_number_sequences (store_id, model, series, last_number)
select t.store_id, 65, t.nfce_series, 0
  from pdv.terminals t
on conflict do nothing;

-- ---------------------------------------------------------------------------------------------
-- Operadores e motoboys
insert into pdv.operators (code, name, password_hash, access_level_id, skip_double_release, is_active)
select v.code, v.name, crypt(v.pwd, gen_salt('bf', 10)), al.id, v.skip_double, v.active
  from (values
    (1, 'MARIA OLIVEIRA', '1234', 1, false, true),
    (2, 'JOAO PEREIRA',   '4321', 1, false, true),
    (5, 'CARLOS MENDES',  '9999', 5, false, true),
    (9, 'PEDRO INATIVO',  '0000', 1, false, false)
  ) as v (code, name, pwd, level_code, skip_double, active)
  join pdv.access_levels al on al.code = v.level_code
on conflict do nothing;

insert into pdv.delivery_drivers (code, name, phone, is_active) values
  (1, 'RODRIGO ALVES',  '11988887777', true),
  (2, 'FELIPE SANTOS',  '11977776666', true),
  (3, 'LUCAS INATIVO',  '11966665555', false)
on conflict do nothing;

-- ---------------------------------------------------------------------------------------------
-- Produtos
insert into pdv.products (code, barcode, name, unit_id, price, cost_price, ncm, is_weighable, show_on_pos, deleted_at)
select v.code, v.barcode, v.name, u.id, v.price, v.cost, v.ncm, v.weighable, v.show_on_pos,
       case when v.deleted then now() end
  from (values
    -- lanches
    (1001, '1001', 'X-BURGUER',                         'UN', 18.90,  7.50, '21069090', false, true,  false),
    (1002, '1002', 'X-SALADA',                          'UN', 21.90,  8.40, '21069090', false, true,  false),
    (1003, '1003', 'X-BACON',                           'UN', 24.90,  9.80, '21069090', false, true,  false),
    (1004, '1004', 'X-EGG',                             'UN', 22.90,  8.90, '21069090', false, true,  false),
    (1005, '1005', 'X-TUDO',                            'UN', 29.90, 12.50, '21069090', false, true,  false),
    (1006, '1006', 'MISTO QUENTE',                      'UN', 12.00,  4.20, '21069090', false, true,  false),
    (1007, '1007', 'HOT DOG SIMPLES',                   'UN', 13.50,  4.80, '21069090', false, true,  false),
    (1008, '1008', 'HOT DOG COMPLETO',                  'UN', 17.90,  6.50, '21069090', false, true,  false),
    (1009, '1009', 'BAURU',                             'UN', 16.50,  6.00, '21069090', false, true,  false),
    (1010, '1010', 'SANDUICHE NATURAL DE FRANGO',       'UN', 15.90,  6.20, '21069090', false, true,  false),
    -- salgados
    (2001, '2001', 'PASTEL DE CARNE',                   'UN', 12.00,  3.80, '19022000', false, true,  false),
    (2002, '2002', 'PASTEL DE QUEIJO',                  'UN', 12.00,  3.60, '19022000', false, true,  false),
    (2003, '2003', 'PASTEL DE FRANGO COM CATUPIRY',     'UN', 13.00,  4.10, '19022000', false, true,  false),
    (2004, '2004', 'COXINHA DE FRANGO',                 'UN',  8.50,  2.60, '19059090', false, true,  false),
    (2005, '2005', 'ESFIHA DE CARNE',                   'UN',  6.50,  1.90, '19059090', false, true,  false),
    (2006, '2006', 'PAO DE QUEIJO',                     'UN',  5.00,  1.20, '19059090', false, true,  false),
    (2007, '2007', 'ENROLADINHO DE SALSICHA',           'UN',  7.50,  2.10, '19059090', false, true,  false),
    -- porções e balança
    (3001, '3001', 'PORCAO DE BATATA FRITA',            'PC', 32.00,  9.50, '20052000', false, true,  false),
    (3002, '3002', 'PORCAO DE CALABRESA ACEBOLADA',     'PC', 38.00, 14.00, '16010000', false, true,  false),
    (3003, '3003', 'PORCAO DE QUEIJO COALHO',           'PC', 34.00, 13.00, '04069090', false, true,  false),
    (3004, '3004', 'REFEICAO POR QUILO',                'KG', 69.90, 28.00, '21069090', true,  true,  false),
    (3005, '3005', 'ACAI NA TIGELA POR QUILO',          'KG', 59.90, 22.00, '20089900', true,  true,  false),
    -- bebidas
    (4001, '7899999000015', 'REFRIGERANTE COLA LATA 350ML',     'UN',  6.50, 3.10, '22021000', false, true, false),
    (4002, '7899999000022', 'REFRIGERANTE GUARANA LATA 350ML',  'UN',  6.00, 2.80, '22021000', false, true, false),
    (4003, '7899999000039', 'REFRIGERANTE COLA 2L',             'UN', 14.00, 7.90, '22021000', false, true, false),
    (4004, '7899999000046', 'AGUA MINERAL SEM GAS 500ML',       'UN',  4.00, 1.10, '22011000', false, true, false),
    (4005, '7899999000053', 'AGUA MINERAL COM GAS 500ML',       'UN',  4.50, 1.30, '22011000', false, true, false),
    (4006, '4006',          'SUCO DE LARANJA NATURAL 500ML',    'UN', 10.00, 3.50, '20091200', false, true, false),
    (4007, '7899999000060', 'SUCO DE UVA CAIXA 1L',             'UN', 12.90, 6.40, '22029000', false, true, false),
    (4008, '7899999000077', 'CHA GELADO LIMAO 450ML',           'UN',  7.50, 3.20, '22029900', false, true, false),
    (4009, '7899999000084', 'ENERGETICO LATA 250ML',            'UN', 11.00, 5.60, '22029900', false, true, false),
    (4010, '7899999000091', 'CERVEJA PILSEN LATA 350ML',        'UN',  7.00, 3.40, '22030000', false, true, false),
    (4011, '7899999000107', 'CERVEJA LONG NECK 355ML',          'UN', 10.00, 4.90, '22030000', false, true, false),
    -- cafés
    (5001, '5001',          'CAFE EXPRESSO',                    'UN',  6.00, 1.20, '21069090', false, true, false),
    (5002, '5002',          'CAPPUCCINO',                       'UN',  9.50, 2.40, '21069090', false, true, false),
    (5003, '5003',          'PINGADO',                          'UN',  5.50, 1.30, '21069090', false, true, false),
    (5004, '7899999000114', 'CAFE TORRADO E MOIDO 500G',        'UN', 24.90, 15.00, '09012100', false, true, false),
    -- sobremesas
    (6001, '7899999000121', 'CHOCOLATE AO LEITE BARRA 90G',     'UN',  7.90, 3.90, '18063210', false, true, false),
    (6002, '6002',          'SORVETE CASQUINHA',                'UN',  5.00, 1.50, '21050010', false, true, false),
    (6003, '7899999000138', 'PICOLE DE FRUTA',                  'UN',  4.50, 1.40, '21050010', false, true, false),
    (6004, '6004',          'PUDIM FATIA',                      'UN',  9.00, 2.80, '21069090', false, true, false),
    (6005, '6005',          'BOLO DE CENOURA FATIA',            'UN',  8.00, 2.20, '19059090', false, true, false),
    -- casos de teste: sem NCM, fora do PDV, excluído
    (7001, '7001',          'MOLHO ESPECIAL ADICIONAL',         'UN',  3.00, 0.60, null,       false, true,  false),
    (7002, '7002',          'COPO DESCARTAVEL',                 'UN',  0.50, 0.10, '21069090', false, false, false),
    (7003, '7899999000145', 'SUCO DE LATA DESCONTINUADO',       'UN',  5.50, 2.50, '22029900', false, true,  true)
  ) as v (code, barcode, name, unit_symbol, price, cost, ncm, weighable, show_on_pos, deleted)
  join pdv.units u on u.symbol = v.unit_symbol
on conflict do nothing;

-- ---------------------------------------------------------------------------------------------
-- Contas bancárias da empresa
insert into pdv.company_bank_accounts (code, store_id, bank_code, branch, account, account_check_digit, description)
select v.code, s.id, v.bank, v.branch, v.account, v.digit, v.descr
  from pdv.stores s,
       (values (1, '341', '0910', '45678',    '9', 'CONTA MOVIMENTO'),
               (2, '001', '3344', '12345',    '6', 'CONTA COBRANCA'),
               (3, '104', '0235', '00098765', '4', 'CONTA DEPOSITOS')) as v (code, bank, branch, account, digit, descr)
 where s.code = 1
on conflict do nothing;

-- ---------------------------------------------------------------------------------------------
-- Cartões: adquirentes, bandeiras, planos
insert into pdv.card_acquirers (code, name, is_default) values
  ('1', 'STONE',  true),
  ('2', 'CIELO',  false),
  ('3', 'REDE',   false),
  ('4', 'ADITUM', false)
on conflict do nothing;

insert into pdv.card_brands (acquirer_id, code, name)
select a.id, b.code, b.name
  from pdv.card_acquirers a
  cross join (values (1, 'VISA'), (2, 'MASTERCARD'), (3, 'ELO'), (4, 'AMEX'), (5, 'HIPERCARD')) as b (code, name)
 where b.code <> 5 or a.code = '3'
on conflict do nothing;

-- Débito (sem AMEX), crédito à vista, parcelado loja 2..6x, parcelado ADM 2..12x.
insert into pdv.card_plans (card_brand_id, dcp_type, installments, fee_percent, settlement_calc_type, settlement_days, company_bank_account_id)
select b.id, p.dcp_type, p.installments, p.fee, 1, p.days, cba.id
  from pdv.card_brands b
  join pdv.company_bank_accounts cba on cba.code = 1
  cross join lateral (
    select 1 as dcp_type, 1 as installments, 1.39::numeric as fee, 1 as days where b.name <> 'AMEX'
    union all select 2, 1, 2.99, 30
    union all select 3, n, 3.49, 30 from generate_series(2, 6) n
    union all select 4, n, round(2.99 + 0.35 * n, 2), 30 from generate_series(2, 12) n
  ) p
on conflict do nothing;

-- ---------------------------------------------------------------------------------------------
-- Formas de pagamento. Códigos e descrições DINHEIRO/PIX são contrato com o front (entidades.md §9).
insert into pdv.payment_methods (code, name, kind, allows_change, requires_customer, requires_bank_account,
                                 locks_installments, default_term_days, default_installments, max_installments,
                                 card_entry_mode, nfce_payment_type_code, show_on_pos, default_sort_order)
values
  (1,   'DINHEIRO',            'cash',              true,  false, false, false,  0, 1,  1, null,  '01', true,  1),
  (2,   'CHEQUE',              'check',             false, true,  false, false, 30, 1,  6, null,  '02', true,  20),
  (3,   'CHEQUE DE TERCEIRO',  'third_party_check', false, true,  false, false, 30, 1,  6, null,  '02', true,  21),
  (4,   'DEPOSITO BANCARIO',   'bank_deposit',      false, false, true,  false,  0, 1,  1, null,  '16', true,  30),
  (6,   'CARTAO',              'card',              false, false, false, false,  0, 1, 12, 'pos', '03', false, 999),
  (7,   'CUPOM ESPECIAL',      'special_coupon',    true,  false, false, false,  0, 1,  1, null,  null, true,  40),
  (9,   'CREDIARIO',           'store_credit',      false, true,  false, false, 30, 3, 10, null,  '05', true,  22),
  (10,  'VALE REFEICAO',       'voucher',           false, false, false, false,  0, 1,  1, null,  '11', true,  12),
  (12,  'BOLETO',              'bank_slip',         false, true,  false, false, 28, 1,  3, null,  '15', true,  23),
  (13,  'CONVENIO EMPRESA',    'agreement',         false, true,  false, true,  30, 1,  1, null,  '05', true,  24),
  (17,  'DELIVERY',            'delivery',          false, false, false, false,  0, 1,  1, null,  '99', true,  50),
  (103, 'RECEBER NA ENTREGA',  'delivery',          false, false, false, false,  0, 1,  1, null,  '99', true,  51),
  (104, 'PIX',                 'pix',               false, false, false, false,  0, 1,  1, null,  '20', true,  2)
on conflict do nothing;

insert into pdv.payment_methods (code, name, kind, card_entry_mode, nfce_payment_type_code, records_as_method_id,
                                 is_virtual, show_on_pos, default_sort_order, max_installments)
select v.code, v.name, v.kind, v.mode, null, card.id, true, true, v.sort_order, 12
  from (values (-1, 'CARTAO POS', 'card_pos', 'pos', 3),
               (-2, 'CARTAO TEF', 'card_tef', 'tef', 4)) as v (code, name, kind, mode, sort_order)
  join pdv.payment_methods card on card.code = 6
on conflict do nothing;

-- Preferências do CAIXA 01 (valem para todos os operadores do terminal).
insert into pdv.payment_method_preferences (terminal_id, operator_id, payment_method_id, is_favorite, is_hidden, sort_order)
select t.id, null, pm.id, v.fav, v.hidden, v.sort_order
  from pdv.terminals t
  cross join (values (1, true, false, 0), (104, true, false, 1), (-2, true, false, 2), (3, false, true, 999))
       as v (method_code, fav, hidden, sort_order)
  join pdv.payment_methods pm on pm.code = v.method_code
 where t.code = 7
on conflict do nothing;

-- ---------------------------------------------------------------------------------------------
-- Clientes
insert into pdv.customers (code, person_type, legal_name, trade_name, tax_id, state_registration, email, status,
                           credit_limit, credit_status, cash_discount_percent, term_discount_percent,
                           default_term_days, default_installments, receipt_preference, notes, customer_since,
                           is_final_consumer)
values
  ('9-9999', 'individual', 'CONSUMIDOR', null, null, null, null, 'active', 0, 'released', 0, 0, null, null, null,
   'Cliente padrao da venda (consumidor final).', '2020-01-01', true),
  ('1-0001', 'individual', 'JOSE CARLOS DA SILVA', null, '12345678909', '123456789', 'jose.silva@example.com', 'active',
   500, 'released', 0, 0, 30, 1, 'email', 'Cliente antigo, almoca todo dia.', '2021-03-10', false),
  ('1-0002', 'individual', 'ANA PAULA SOUZA', null, '98765432100', null, 'ana.souza@example.com', 'active',
   1000, 'released', 5, 0, 30, 2, null, null, '2022-07-01', false),
  ('1-0003', 'individual', 'MARCOS SOUZA', null, '11144477735', null, null, 'active',
   300, 'released', 0, 0, null, null, null, 'Marido da Ana Paula (mesmo telefone fixo).', '2022-07-01', false),
  ('1-0004', 'individual', 'RICARDO ALMEIDA', null, '52998224725', null, null, 'active',
   200, 'blocked', 0, 0, null, null, null, 'Credito bloqueado pela gerencia.', '2023-02-15', false),
  ('1-0005', 'individual', 'FERNANDA LIMA', null, '39053344705', null, null, 'active',
   0, 'negative', 0, 0, null, null, null, 'Negativada (cheque devolvido).', '2023-05-20', false),
  ('1-0006', 'individual', 'JULIANA COSTA', null, '28625587887', null, 'juliana.costa@example.com', 'active',
   0, 'released', 0, 0, null, null, 'email', null, '2024-01-08', false),
  ('2-0001', 'company', 'PADARIA BOM PAO LTDA', 'PADARIA BOM PAO', '45337715000172', '635123456110', 'compras@bompao.example.com', 'active',
   3000, 'released', 0, 2, 28, 1, null, 'Compra salgados para revenda; paga no boleto.', '2021-11-03', false),
  ('2-0002', 'company', 'ESCRITORIO CONTABIL ALFA LTDA', 'CONTABIL ALFA', '22334455000186', null, null, 'inactive',
   0, 'inactive', 0, 0, null, null, null, 'Encerrou o convenio.', '2020-06-30', false)
on conflict do nothing;

insert into pdv.customer_phones (customer_id, position, phone)
select c.id, v.position, v.phone
  from (values ('1-0001', 1, '11987654321'),
               ('1-0002', 1, '11991234567'), ('1-0002', 2, '1133334444'),
               ('1-0003', 1, '1133334444'),  ('1-0003', 2, '11995556666'),
               ('1-0004', 1, '11993332222'),
               ('1-0005', 1, '11992221111'),
               ('1-0006', 1, '19981112222'),
               ('2-0001', 1, '1144445555'),  ('2-0001', 2, '11940001234'), ('2-0001', 3, '1144445556')) as v (code, position, phone)
  join pdv.customers c on c.code = v.code
on conflict do nothing;

insert into pdv.customer_addresses (customer_id, street, street_number, complement, district, city_code, zip_code,
                                    phone, reference, is_default)
select c.id, v.street, v.num, v.compl, v.district, v.city, v.zip, v.phone, v.ref, v.is_default
  from (values
    ('1-0001', 'RUA AUGUSTA',             '1500', 'APTO 52',  'CONSOLACAO',      3550308, '01304001', '11987654321', 'PERTO DO METRO',   true),
    ('1-0002', 'RUA DOS PINHEIROS',       '320',  null,       'PINHEIROS',       3550308, '05422000', '1133334444',  'CASA AZUL',        true),
    ('1-0002', 'AVENIDA BRIGADEIRO FARIA LIMA', '2000', 'CONJ 101', 'JARDIM PAULISTANO', 3550308, '01452000', '11991234567', 'TRABALHO', false),
    ('1-0003', 'RUA DOS PINHEIROS',       '320',  null,       'PINHEIROS',       3550308, '05422000', '1133334444',  'CASA AZUL',        true),
    ('1-0006', 'RUA BARAO DE JAGUARA',    '900',  null,       'CENTRO',          3509502, '13015001', '19981112222', null,               true),
    ('2-0001', 'RUA DAS FIGUEIRAS',       '45',   'LOJA',     'JARDIM',          3547809, '09080300', '1144445555',  null,               true)
  ) as v (code, street, num, compl, district, city, zip, phone, ref, is_default)
  join pdv.customers c on c.code = v.code
 where not exists (select 1 from pdv.customer_addresses a where a.customer_id = c.id and a.street = v.street);

-- Contas de cheque: José tem 1 (auto-preenche), Ana tem 2 (abre a seleção), os outros nenhuma.
insert into pdv.customer_bank_accounts (account_code, customer_id, bank_code, branch, branch_check_digit, account,
                                        account_check_digit, clearing_code, c1)
select lpad(nextval('pdv.customer_bank_account_code_seq')::text, 6, '0'), c.id, v.bank, v.branch, v.bdig, v.account, v.adig, '018', v.c1
  from (values ('1-0001', '341', '1234', '5', '98765',  '4', '7'),
               ('1-0002', '001', '4321', '0', '112233', '9', '3'),
               ('1-0002', '237', '0567', '1', '445566', '2', '8')) as v (code, bank, branch, bdig, account, adig, c1)
  join pdv.customers c on c.code = v.code
 where not exists (select 1 from pdv.customer_bank_accounts x
                    where x.customer_id = c.id and x.bank_code = v.bank and x.account = v.account);

-- ---------------------------------------------------------------------------------------------
-- Comandas: três abertas com itens e uma fechada.
insert into pdv.tabs (store_id, number, status, table_number, customer_name, opened_at, closed_at)
select s.id, v.number, v.status, v.table_number, v.customer_name, now() - v.age, v.closed
  from pdv.stores s,
       (values ('10', 'open',   '4',  'CARLOS',  interval '45 minutes', null::timestamptz),
               ('15', 'open',   '7',  'MESA 7',  interval '20 minutes', null),
               ('22', 'open',   null, 'JULIANA', interval '5 minutes',  null),
               ('08', 'closed', '2',  'RAFAEL',  interval '1 day',      now() - interval '23 hours')
       ) as v (number, status, table_number, customer_name, age, closed)
 where s.code = 1
   and not exists (select 1 from pdv.tabs t where t.store_id = s.id and t.number = v.number);

insert into pdv.tab_items (tab_id, line_number, product_id, description, quantity, unit_price, total, status, operator_id, created_at)
select t.id, v.line, p.id, p.name, v.qty, p.price, round(v.qty * p.price, 2), v.status, o.id, t.opened_at + v.after
  from (values
    ('10', 1, 1002, 2::numeric, 'open',      interval '0 minutes'),
    ('10', 2, 4001, 2,          'open',      interval '1 minute'),
    ('10', 3, 3001, 1,          'open',      interval '15 minutes'),
    ('15', 1, 4010, 3,          'open',      interval '0 minutes'),
    ('15', 2, 3002, 1,          'open',      interval '5 minutes'),
    ('22', 1, 2001, 1,          'open',      interval '0 minutes'),
    ('22', 2, 4006, 1,          'open',      interval '0 minutes'),
    ('22', 3, 2004, 2,          'cancelled', interval '1 minute'),
    ('08', 1, 1005, 1,          'closed',    interval '0 minutes'),
    ('08', 2, 4003, 1,          'closed',    interval '2 minutes')
  ) as v (tab_number, line, product_code, qty, status, after)
  join pdv.tabs t on t.number = v.tab_number
  join pdv.products p on p.code = v.product_code
  join pdv.operators o on o.code = 1
on conflict do nothing;
