-- Seed 0001 — Tabelas de referência: UFs, cidades (capitais + algumas de SP), NCMs, unidades,
-- bancos, meios de pagamento da NFC-e (tPag), níveis de acesso e operações protegidas.
-- Idempotente: pode rodar de novo sem duplicar (on conflict do nothing).

insert into pdv.states (ibge_code, abbreviation, name) values
  (11, 'RO', 'RONDONIA'), (12, 'AC', 'ACRE'), (13, 'AM', 'AMAZONAS'), (14, 'RR', 'RORAIMA'),
  (15, 'PA', 'PARA'), (16, 'AP', 'AMAPA'), (17, 'TO', 'TOCANTINS'), (21, 'MA', 'MARANHAO'),
  (22, 'PI', 'PIAUI'), (23, 'CE', 'CEARA'), (24, 'RN', 'RIO GRANDE DO NORTE'), (25, 'PB', 'PARAIBA'),
  (26, 'PE', 'PERNAMBUCO'), (27, 'AL', 'ALAGOAS'), (28, 'SE', 'SERGIPE'), (29, 'BA', 'BAHIA'),
  (31, 'MG', 'MINAS GERAIS'), (32, 'ES', 'ESPIRITO SANTO'), (33, 'RJ', 'RIO DE JANEIRO'), (35, 'SP', 'SAO PAULO'),
  (41, 'PR', 'PARANA'), (42, 'SC', 'SANTA CATARINA'), (43, 'RS', 'RIO GRANDE DO SUL'),
  (50, 'MS', 'MATO GROSSO DO SUL'), (51, 'MT', 'MATO GROSSO'), (52, 'GO', 'GOIAS'), (53, 'DF', 'DISTRITO FEDERAL')
on conflict do nothing;

-- Capitais (27) + municípios de SP. CEP = CEP geral/central do município.
insert into pdv.cities (ibge_code, state_code, name, zip_code) values
  (1100205, 11, 'PORTO VELHO', '76801000'),
  (1200401, 12, 'RIO BRANCO', '69900000'),
  (1302603, 13, 'MANAUS', '69000000'),
  (1400100, 14, 'BOA VISTA', '69300000'),
  (1501402, 15, 'BELEM', '66000000'),
  (1600303, 16, 'MACAPA', '68900000'),
  (1721000, 17, 'PALMAS', '77000000'),
  (2111300, 21, 'SAO LUIS', '65000000'),
  (2211001, 22, 'TERESINA', '64000000'),
  (2304400, 23, 'FORTALEZA', '60000000'),
  (2408102, 24, 'NATAL', '59000000'),
  (2507507, 25, 'JOAO PESSOA', '58000000'),
  (2611606, 26, 'RECIFE', '50000000'),
  (2704302, 27, 'MACEIO', '57000000'),
  (2800308, 28, 'ARACAJU', '49000000'),
  (2927408, 29, 'SALVADOR', '40000000'),
  (3106200, 31, 'BELO HORIZONTE', '30000000'),
  (3205309, 32, 'VITORIA', '29000000'),
  (3304557, 33, 'RIO DE JANEIRO', '20000000'),
  (3550308, 35, 'SAO PAULO', '01000000'),
  (3509502, 35, 'CAMPINAS', '13000000'),
  (3548500, 35, 'SANTOS', '11000000'),
  (3518800, 35, 'GUARULHOS', '07000000'),
  (3547809, 35, 'SANTO ANDRE', '09000000'),
  (3548708, 35, 'SAO BERNARDO DO CAMPO', '09600000'),
  (3534401, 35, 'OSASCO', '06000000'),
  (3543402, 35, 'RIBEIRAO PRETO', '14000000'),
  (3552205, 35, 'SOROCABA', '18000000'),
  (3549904, 35, 'SAO JOSE DOS CAMPOS', '12200000'),
  (3525904, 35, 'JUNDIAI', '13200000'),
  (4106902, 41, 'CURITIBA', '80000000'),
  (4205407, 42, 'FLORIANOPOLIS', '88000000'),
  (4314902, 43, 'PORTO ALEGRE', '90000000'),
  (5002704, 50, 'CAMPO GRANDE', '79000000'),
  (5103403, 51, 'CUIABA', '78000000'),
  (5208707, 52, 'GOIANIA', '74000000'),
  (5300108, 53, 'BRASILIA', '70000000')
on conflict do nothing;

-- NCMs usados pelos produtos + um expirado (22029000, desdobrado em 2202.91/2202.99 em 2017)
-- para testar /nfce/validar-ncm e /nfce/validar-ncm-cadastro.
insert into pdv.ncm_codes (code, description, valid_from, valid_until, is_active) values
  ('21069090', 'Outras preparacoes alimenticias nao especificadas (lanches, sanduiches, refeicoes)', '2012-01-01', null, true),
  ('19022000', 'Massas alimenticias recheadas (pastel)', '2012-01-01', null, true),
  ('19059090', 'Outros produtos de padaria, pastelaria ou da industria de bolachas e biscoitos', '2012-01-01', null, true),
  ('16010000', 'Enchidos e produtos semelhantes, de carne (salsicha, linguica)', '2012-01-01', null, true),
  ('20052000', 'Batatas preparadas ou conservadas, exceto em vinagre', '2012-01-01', null, true),
  ('04069090', 'Outros queijos', '2012-01-01', null, true),
  ('22021000', 'Aguas, incluindo minerais e gaseificadas, adicionadas de acucar ou edulcorantes (refrigerantes)', '2012-01-01', null, true),
  ('22011000', 'Aguas minerais e aguas gaseificadas', '2012-01-01', null, true),
  ('22029900', 'Outras bebidas nao alcoolicas', '2017-01-01', null, true),
  ('20091200', 'Suco de laranja, nao congelado, valor Brix <= 20', '2012-01-01', null, true),
  ('22030000', 'Cervejas de malte', '2012-01-01', null, true),
  ('09012100', 'Cafe torrado, nao descafeinado', '2012-01-01', null, true),
  ('18063210', 'Chocolate em barras, tabletes ou paus, nao recheados', '2012-01-01', null, true),
  ('21050010', 'Sorvetes', '2012-01-01', null, true),
  ('20089900', 'Outras frutas preparadas ou conservadas (acai)', '2012-01-01', null, true),
  ('22029000', 'Outras bebidas nao alcoolicas (codigo extinto)', '2012-01-01', '2016-12-31', false)
on conflict do nothing;

insert into pdv.units (code, symbol, description, is_fractional) values
  (1, 'UN', 'UNIDADE', false),
  (2, 'KG', 'QUILOGRAMA', true),
  (3, 'LT', 'LITRO', true),
  (4, 'PC', 'PORCAO', false)
on conflict do nothing;

insert into pdv.banks (code, name) values
  ('001', 'BANCO DO BRASIL S.A.'),
  ('033', 'BANCO SANTANDER (BRASIL) S.A.'),
  ('077', 'BANCO INTER S.A.'),
  ('104', 'CAIXA ECONOMICA FEDERAL'),
  ('237', 'BANCO BRADESCO S.A.'),
  ('260', 'NU PAGAMENTOS S.A.'),
  ('341', 'ITAU UNIBANCO S.A.'),
  ('336', 'BANCO C6 S.A.'),
  ('748', 'BANCO COOPERATIVO SICREDI S.A.'),
  ('756', 'BANCO COOPERATIVO SICOOB S.A.')
on conflict do nothing;

-- tPag (leiaute NFC-e 4.00, NT 2020.006 e NT 2023.004).
insert into pdv.nfce_payment_types (code, name) values
  ('01', 'DINHEIRO'),
  ('02', 'CHEQUE'),
  ('03', 'CARTAO DE CREDITO'),
  ('04', 'CARTAO DE DEBITO'),
  ('05', 'CREDITO LOJA'),
  ('10', 'VALE ALIMENTACAO'),
  ('11', 'VALE REFEICAO'),
  ('12', 'VALE PRESENTE'),
  ('13', 'VALE COMBUSTIVEL'),
  ('15', 'BOLETO BANCARIO'),
  ('16', 'DEPOSITO BANCARIO'),
  ('17', 'PAGAMENTO INSTANTANEO (PIX) - DINAMICO'),
  ('18', 'TRANSFERENCIA BANCARIA, CARTEIRA DIGITAL'),
  ('19', 'PROGRAMA DE FIDELIDADE, CASHBACK, CREDITO VIRTUAL'),
  ('20', 'PAGAMENTO INSTANTANEO (PIX) - ESTATICO'),
  ('90', 'SEM PAGAMENTO'),
  ('99', 'OUTROS')
on conflict do nothing;

insert into pdv.access_levels (code, description, rank, max_discount_percent) values
  (1, 'OPERADOR', 10, 5),
  (5, 'SUPERVISOR', 50, 30),
  (9, 'GERENTE', 90, null)
on conflict do nothing;

-- 26 vem do front legado. Os demais códigos são novos da V2 (decisoes.md item 8: estorno, desconto acima do teto).
insert into pdv.protected_operations (code, name, required_access_level_id, requires_password, double_release)
select v.code, v.name, al.id, v.requires_password, v.double_release
  from (values
    (26, 'LIBERACAO DE CREDITO',               5, true, false),
    (30, 'CANCELAMENTO DE VENDA',              5, true, true),
    (31, 'ESTORNO DE ITEM',                    5, true, false),
    (32, 'DESCONTO ACIMA DO LIMITE',           5, true, false)
  ) as v (code, name, level_code, requires_password, double_release)
  join pdv.access_levels al on al.code = v.level_code
on conflict do nothing;
