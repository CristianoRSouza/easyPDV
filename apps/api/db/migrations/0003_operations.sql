-- 0003 — Operação: sessão de caixa e movimentos, venda (itens, pagamentos, parcelas, cartão, cheque,
-- delivery), liberações por senha, transações e eventos TEF, comandas e NFC-e.

-- ---------------------------------------------------------------------------------------------
-- Sessão de caixa
create table pdv.cash_sessions (
  id                          bigint generated always as identity primary key,
  terminal_id                 bigint not null references pdv.terminals (id),
  operator_id                 bigint not null references pdv.operators (id),
  kind                        text   not null default 'sale',
  status                      text   not null default 'open',
  business_date               date   not null default (now() at time zone 'America/Sao_Paulo')::date,
  opened_at                   timestamptz not null default now(),
  opening_float               numeric(14,2) not null default 0,
  closed_at                   timestamptz,
  closed_by_supervisor_id     bigint references pdv.operators (id),
  closing_amount              numeric(14,2),
  last_sale_number            integer not null default 0,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),
  constraint cash_sessions_kind_check check (kind in ('sale')),
  constraint cash_sessions_status_check check (status in ('open', 'closed', 'expired')),
  constraint cash_sessions_closed_consistency_check check ((status = 'open') = (closed_at is null)),
  constraint cash_sessions_opening_float_check check (opening_float >= 0),
  constraint cash_sessions_closing_amount_check check (closing_amount >= 0),
  constraint cash_sessions_last_sale_number_check check (last_sale_number >= 0)
);
comment on table pdv.cash_sessions is 'Sessão (controle) de caixa. FB: TBL_CONTROLECAIXA. Rotas /caixa/status, GET e POST /caixa/abertura.';
comment on column pdv.cash_sessions.id is 'FB: TBL_CONTROLECAIXA.N_CONTROLECAIXA. API: n_controlecaixa / N_ControleCaixa (inteiro global, não reinicia por terminal).';
comment on column pdv.cash_sessions.kind is 'FB: TBL_CONTROLECAIXA.STR_TIPOCONTROLE = ''V'' (sale).';
comment on column pdv.cash_sessions.status is 'open | closed | expired. expired = ficou aberta de um dia anterior e foi encerrada automaticamente ao abrir a próxima (o legado considera "aberto" só o caixa de hoje).';
comment on column pdv.cash_sessions.business_date is 'Dia do movimento em America/Sao_Paulo. FB: TBL_CONTROLECAIXA.D_ABERTURA. "Aberto" no /caixa/status = status open e business_date = hoje.';
comment on column pdv.cash_sessions.opened_at is 'API: dataAbertura / horaAbertura.';
comment on column pdv.cash_sessions.opening_float is 'Suprimento inicial. API: suprimentoInicial. Também gravado em cash_movements (opening_float).';
comment on column pdv.cash_sessions.closed_at is 'FB: TBL_CONTROLECAIXA.D_FECHAMENTO.';
comment on column pdv.cash_sessions.closed_by_supervisor_id is 'FB: TBL_CONTROLECAIXA.N_SUPERVISORFECHAMENTO.';
comment on column pdv.cash_sessions.closing_amount is 'Saldo final apurado no fechamento; base do saldoAnterior do próximo caixa do terminal.';
comment on column pdv.cash_sessions.last_sale_number is 'Último n_codigocupom usado nesta sessão. A API reserva o próximo com UPDATE ... SET last_sale_number = last_sale_number + 1 RETURNING (substitui o MAX+1 sem trava do legado).';
create unique index cash_sessions_one_open_per_terminal_idx on pdv.cash_sessions (terminal_id) where status = 'open';
comment on index pdv.cash_sessions_one_open_per_terminal_idx is 'No máximo UMA sessão aberta por terminal.';
create index cash_sessions_terminal_opened_idx on pdv.cash_sessions (terminal_id, opened_at desc);

-- Movimentos de caixa
create table pdv.cash_movements (
  id                bigint generated always as identity primary key,
  cash_session_id   bigint not null references pdv.cash_sessions (id),
  kind              text   not null,
  amount            numeric(14,2) not null,
  operator_id       bigint not null references pdv.operators (id),
  notes             text,
  created_at        timestamptz not null default now(),
  constraint cash_movements_kind_check check (kind in ('opening_float', 'supply', 'withdrawal')),
  constraint cash_movements_amount_check check (amount >= 0)
);
comment on table pdv.cash_movements is 'Suprimento inicial, suprimento e sangria. Hoje só o opening_float tem rota (POST /caixa/abertura); sangria/suprimento/fechamento são menus sem tela no legado.';
create index cash_movements_session_idx on pdv.cash_movements (cash_session_id);

-- ---------------------------------------------------------------------------------------------
-- Liberação por senha (log). Criada antes da venda porque a venda e o pagamento apontam para ela.
create table pdv.release_authorizations (
  id                              bigint generated always as identity primary key,
  protected_operation_id          bigint   not null references pdv.protected_operations (id),
  terminal_id                     bigint   not null references pdv.terminals (id),
  cash_session_id                 bigint references pdv.cash_sessions (id),
  sale_id                         bigint,
  requested_by_operator_id        bigint   not null references pdv.operators (id),
  authorized_by_operator_id       bigint   not null references pdv.operators (id),
  stage                           smallint not null default 1,
  first_stage_authorization_id    bigint references pdv.release_authorizations (id),
  notes                           text,
  used_at                         timestamptz,
  created_at                      timestamptz not null default now(),
  constraint release_authorizations_stage_check check (stage in (1, 2)),
  constraint release_authorizations_stage_link_check check ((stage = 2) = (first_stage_authorization_id is not null))
);
comment on table pdv.release_authorizations is 'Toda liberação validada em /operador/validarsenha (decisoes.md item 8). O id volta como id_liberacao e pode ser mandado às rotas protegidas. Sem id_liberacao a API registra o próprio operador como liberador.';
comment on column pdv.release_authorizations.protected_operation_id is 'API: codigo_operacao (26 = Liberação de Crédito).';
comment on column pdv.release_authorizations.authorized_by_operator_id is 'API: codigo_operador_digitado / cod_operador_autorizador.';
comment on column pdv.release_authorizations.stage is 'API: etapa 1 ou 2 (dupla liberação).';
comment on column pdv.release_authorizations.first_stage_authorization_id is 'Na etapa 2, a liberação da etapa 1 (autorizador tem de ser outro operador — regra da API).';
comment on column pdv.release_authorizations.notes is 'API: observacao_senha.';
comment on column pdv.release_authorizations.used_at is 'Quando foi consumida por uma operação (impede reuso).';
create index release_authorizations_sale_idx on pdv.release_authorizations (sale_id) where sale_id is not null;

-- ---------------------------------------------------------------------------------------------
-- Venda (cupom)
create table pdv.sales (
  id                                bigint generated always as identity primary key,
  cash_session_id                   bigint  not null references pdv.cash_sessions (id),
  number                            integer not null,
  status                            text    not null default 'open',
  operation_type                    smallint not null default 1,
  operator_id                       bigint  not null references pdv.operators (id),
  seller_id                         bigint  not null references pdv.operators (id),
  customer_id                       bigint  not null references pdv.customers (id),
  price_table                       text    not null default '1',
  adjustment_type                   text    not null default 'amount',
  adjustment_percent                numeric(7,4)  not null default 0,
  adjustment_amount                 numeric(14,2) not null default 0,
  product_adjustment_percent        numeric(7,4)  not null default 0,
  product_adjustment_amount         numeric(14,2) not null default 0,
  service_adjustment_percent        numeric(7,4)  not null default 0,
  service_adjustment_amount         numeric(14,2) not null default 0,
  gross_total                       numeric(14,2) not null default 0,
  net_total                         numeric(14,2) not null default 0,
  cost_total                        numeric(14,2) not null default 0,
  freight_total                     numeric(14,2) not null default 0,
  other_receipts_total              numeric(14,2) not null default 0,
  paid_total                        numeric(14,2) not null default 0,
  change_total                      numeric(14,2) not null default 0,
  items_count                       integer       not null default 0,
  goods_quantity                    numeric(14,3) not null default 0,
  closed_at                         timestamptz,
  cancelled_at                      timestamptz,
  cancel_reason                     text,
  cancelled_by_operator_id          bigint references pdv.operators (id),
  cancel_released_by_operator_id    bigint references pdv.operators (id),
  cancel_release_authorization_id   bigint references pdv.release_authorizations (id),
  created_at                        timestamptz not null default now(),
  updated_at                        timestamptz not null default now(),
  constraint sales_cash_session_number_key unique (cash_session_id, number),
  constraint sales_number_check check (number > 0),
  constraint sales_status_check check (status in ('open', 'closed', 'cancelled')),
  constraint sales_adjustment_type_check check (adjustment_type in ('percent', 'amount')),
  constraint sales_adjustment_percent_check check (adjustment_percent between -100 and 1000),
  constraint sales_totals_check check (
    gross_total >= 0 and net_total >= 0 and cost_total >= 0 and freight_total >= 0
    and other_receipts_total >= 0 and paid_total >= 0 and change_total >= 0
    and items_count >= 0 and goods_quantity >= 0),
  constraint sales_closed_check check ((status = 'closed') = (closed_at is not null)),
  constraint sales_cancelled_check check (
    (status = 'cancelled') = (cancelled_at is not null)
    and (status <> 'cancelled' or (cancel_reason is not null and char_length(btrim(cancel_reason)) between 15 and 300
                                   and cancelled_by_operator_id is not null)))
);
comment on table pdv.sales is 'Venda (cupom). FB: TBL_VENDACUPOM. Rotas /venda/nova, /venda/aberta, /venda/desconto, /venda/estornar, /venda/cliente/atualizar, /venda/finalizar. Chave natural (cash_session_id, number) = (n_controlecaixa, n_codigocupom).';
comment on column pdv.sales.number is 'FB: TBL_VENDACUPOM.N_CODIGOCUPOM. API: n_codigocupom / N_CodigoCupom; str_codigocupom = lpad(number, 6, ''0''). Sequência por sessão (cash_sessions.last_sale_number).';
comment on column pdv.sales.status is 'open (FB STR_SENDO_ALTERADO = ''A'') | closed (finalizada por /venda/finalizar ou /nfce/emitir) | cancelled (FB STR_ESTORNADO = ''S'').';
comment on column pdv.sales.operation_type is 'FB: N_OPERACAO (1 = venda).';
comment on column pdv.sales.operator_id is 'FB: N_CODIGOOPERADOR. O legado usa o operador do caixa e ignora o n_codigooperador do corpo.';
comment on column pdv.sales.seller_id is 'FB: N_CODIGOVENDEDOR. API: vendedor.codigo / N_CodigoVendedor, NomeVendedor.';
comment on column pdv.sales.customer_id is 'FB: STR_CODIGOCLIENTE (padrão 9-9999 CONSUMIDOR).';
comment on column pdv.sales.price_table is 'FB: STR_TABELA = ''1''.';
comment on column pdv.sales.adjustment_type is 'Desconto/acréscimo geral por percentual ou valor. API: str_tipo_desconto "%" (percent) / "R$" (amount).';
comment on column pdv.sales.adjustment_percent is 'Com sinal: negativo = desconto, positivo = acréscimo. FB: N_DESC_ACRE_PORC_GERAL. API: n_desc_acre_porc_geral.';
comment on column pdv.sales.adjustment_amount is 'Com sinal. FB: N_DESC_ACRE_DINH_GERAL. API: n_desc_acre_dinh_geral.';
comment on column pdv.sales.product_adjustment_percent is 'Desconto/acréscimo efetivo sobre produtos (com sinal). API: descontos.desc_acre_porc_prod (idem _amount = desc_acre_dinh_prod).';
comment on column pdv.sales.service_adjustment_percent is 'API: descontos.desc_acre_porc_serv (idem _amount = desc_acre_dinh_serv).';
comment on column pdv.sales.gross_total is 'Soma bruta dos itens não estornados. API: totais.total_bruto.';
comment on column pdv.sales.net_total is 'Total a pagar (itens líquidos + frete). API: totais.total_liquido.';
comment on column pdv.sales.cost_total is 'API: totais.total_custo.';
comment on column pdv.sales.freight_total is 'Taxa de entrega do delivery. FB: N_TOTAL_FRETE. API: delivery.TotalFrete.';
comment on column pdv.sales.other_receipts_total is 'API: totais.total_outros_receb.';
comment on column pdv.sales.paid_total is 'Soma dos lançamentos (cache mantido pela API a cada add/edit/delete de pagamento).';
comment on column pdv.sales.change_total is 'Troco total. FB: N_TROCO.';
comment on column pdv.sales.items_count is 'Linhas não estornadas. API: totais.qtd_itens.';
comment on column pdv.sales.goods_quantity is 'Soma das quantidades não estornadas. API: totais.qtd_mercadorias.';
comment on column pdv.sales.cancel_reason is 'API: motivo_cancelamento (15..300 caracteres).';
comment on column pdv.sales.cancel_released_by_operator_id is 'API: n_codigooperador_liberacao.';
create unique index sales_one_open_per_session_idx on pdv.sales (cash_session_id) where status = 'open';
comment on index pdv.sales_one_open_per_session_idx is 'No máximo UMA venda aberta por sessão de caixa (/venda/aberta devolve "a" venda aberta do caixa).';
create index sales_customer_idx on pdv.sales (customer_id);
create index sales_created_at_idx on pdv.sales (created_at);

alter table pdv.release_authorizations
  add constraint release_authorizations_sale_id_fkey foreign key (sale_id) references pdv.sales (id);

-- Item da venda
create table pdv.sale_items (
  id                   bigint generated always as identity primary key,
  sale_id              bigint  not null references pdv.sales (id) on delete cascade,
  line_number          integer not null,
  product_id           bigint  not null references pdv.products (id),
  product_code         text    not null,
  description          text    not null,
  unit_symbol          text    not null,
  ncm                  char(8),
  is_service           boolean not null default false,
  quantity             numeric(14,3) not null,
  unit_price_gross     numeric(14,2) not null,
  unit_price_net       numeric(14,2) not null,
  unit_cost            numeric(14,2) not null default 0,
  total_gross          numeric(14,2) not null,
  discount_amount      numeric(14,2) not null default 0,
  surcharge_amount     numeric(14,2) not null default 0,
  total_net            numeric(14,2) not null,
  is_voided            boolean not null default false,
  voided_at            timestamptz,
  voided_by_operator_id bigint references pdv.operators (id),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint sale_items_sale_line_key unique (sale_id, line_number),
  constraint sale_items_line_number_check check (line_number > 0),
  constraint sale_items_quantity_check check (quantity > 0),
  constraint sale_items_values_check check (
    unit_price_gross >= 0 and unit_price_net >= 0 and unit_cost >= 0 and total_gross >= 0
    and discount_amount >= 0 and surcharge_amount >= 0 and total_net >= 0),
  constraint sale_items_ncm_check check (ncm ~ '^\d{8}$'),
  constraint sale_items_voided_check check (is_voided = (voided_at is not null))
);
comment on table pdv.sale_items is 'Itens da venda. Rotas /venda/item/add, PUT /venda/item, /venda/aberta (Itens[]), /nfce/validar-ncm, /nfce/corrigir-ncm.';
comment on column pdv.sale_items.line_number is 'API: n_itemproduto (sequência dentro da venda).';
comment on column pdv.sale_items.product_code is 'Snapshot. API: str_codigoproduto.';
comment on column pdv.sale_items.description is 'Snapshot. API: str_descricao.';
comment on column pdv.sale_items.ncm is 'Snapshot fiscal do NCM (corrigível por /nfce/corrigir-ncm junto com o cadastro). API: str_ncm.';
comment on column pdv.sale_items.quantity is 'Sempre > 0: estornar não zera a quantidade, marca is_voided (o legado manda quantidade 0 + estorno "S").';
comment on column pdv.sale_items.unit_price_gross is 'API: valores.preco_unitario_bruto.';
comment on column pdv.sale_items.unit_price_net is 'API: valores.preco_unitario_liquido.';
comment on column pdv.sale_items.total_gross is 'API: valores.total_item_bruto.';
comment on column pdv.sale_items.discount_amount is 'Rateio do desconto geral. API: valores.desconto.';
comment on column pdv.sale_items.surcharge_amount is 'Rateio do acréscimo geral. API: valores.acrescimo.';
comment on column pdv.sale_items.total_net is 'API: valores.total_item_liquido / n_totalitem.';
comment on column pdv.sale_items.is_voided is 'Estorno lógico do item. API: str_estornado "S"/"N".';

-- ---------------------------------------------------------------------------------------------
-- Pagamento lançado (lançamento)
create table pdv.sale_payments (
  id                         bigint generated always as identity primary key,
  sale_id                    bigint  not null references pdv.sales (id) on delete cascade,
  line_number                integer not null,
  payment_method_id          bigint  not null references pdv.payment_methods (id),
  receivable_code            text,
  amount                     numeric(14,2) not null,
  change_amount              numeric(14,2) not null default 0,
  installments_count         integer not null default 1,
  term_days                  integer not null default 0,
  has_down_payment           boolean not null default false,
  keep_same_day_of_month     boolean not null default false,
  nfce_payment_type_code     char(2) references pdv.nfce_payment_types (code),
  company_bank_account_id    bigint references pdv.company_bank_accounts (id),
  release_authorization_id   bigint references pdv.release_authorizations (id),
  operator_id                bigint not null references pdv.operators (id),
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  constraint sale_payments_sale_line_key unique (sale_id, line_number),
  constraint sale_payments_line_number_check check (line_number > 0),
  constraint sale_payments_amount_check check (amount > 0),
  constraint sale_payments_change_amount_check check (change_amount >= 0 and change_amount < amount),
  constraint sale_payments_installments_check check (installments_count >= 1),
  constraint sale_payments_term_days_check check (term_days >= 0)
);
comment on table pdv.sale_payments is 'Lançamento de pagamento (um por chamada de /venda/formapagto/add ou /venda/tef/finalizar-transacao). Lido por GET /venda/formapagto (uma linha por parcela, via payment_installments). Excluir = apagar a linha (cascata nas parcelas e detalhes).';
comment on column pdv.sale_payments.line_number is 'API: N_ItemFormaPagto / n_itemformapagto. Também é o ItemParcela (agrupa as parcelas do lançamento — decisoes.md item 11).';
comment on column pdv.sale_payments.payment_method_id is 'Forma real gravada. Cartão POS/TEF (-1/-2) grava como 6 CARTÃO (payment_methods.records_as_method_id); o modo fica em sale_payment_cards.entry_mode.';
comment on column pdv.sale_payments.receivable_code is 'API: N_CodigoAReceber / n_codigoareceber (string; vazio só no cupom especial, forma 7). Gerado com pdv.receivable_code_seq.';
comment on column pdv.sale_payments.amount is 'Valor lançado (pode exceder o restante quando a forma permite troco). API: Valor / valor.';
comment on column pdv.sale_payments.change_amount is 'Troco deste lançamento (calculado pelo servidor).';
comment on column pdv.sale_payments.installments_count is 'API: Parcelas / parcelas.';
comment on column pdv.sale_payments.term_days is 'Prazo da 1ª parcela. API: PrazoDias / prazodias.';
comment on column pdv.sale_payments.has_down_payment is 'API: AtivarEntrada.';
comment on column pdv.sale_payments.keep_same_day_of_month is 'API: ManterMesmoDiaMes (só com prazo 30; o front legado manda sempre true).';
comment on column pdv.sale_payments.nfce_payment_type_code is 'tPag que este lançamento usa na NFC-e. Cupom especial: API FormaPagtoCupomEspecial (decisoes.md item 6).';
comment on column pdv.sale_payments.company_bank_account_id is 'API: CodContaBancaria (obrigatória na forma 4).';
comment on column pdv.sale_payments.release_authorization_id is 'id_liberacao opcional (crédito acima do limite) — decisoes.md item 8.';
create unique index sale_payments_receivable_code_idx on pdv.sale_payments (receivable_code) where receivable_code is not null;
create sequence pdv.receivable_code_seq;
comment on sequence pdv.receivable_code_seq is 'Gera sale_payments.receivable_code (lpad(nextval, 6, ''0'')).';

-- Parcela (a receber)
create table pdv.payment_installments (
  id                      bigint generated always as identity primary key,
  sale_payment_id         bigint  not null references pdv.sale_payments (id) on delete cascade,
  installment_number      integer not null,
  is_down_payment         boolean not null default false,
  amount                  numeric(14,2) not null,
  term_days               integer not null default 0,
  due_date                date    not null,
  document_number         text,
  document_check_digit    text,
  bank_slip_number        text,
  status                  text    not null default 'open',
  paid_at                 timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint payment_installments_payment_number_key unique (sale_payment_id, installment_number),
  constraint payment_installments_number_check check (installment_number > 0),
  constraint payment_installments_amount_check check (amount > 0),
  constraint payment_installments_term_days_check check (term_days >= 0),
  constraint payment_installments_status_check check (status in ('open', 'paid', 'cancelled')),
  constraint payment_installments_paid_check check ((status = 'paid') = (paid_at is not null))
);
comment on table pdv.payment_installments is 'Parcelas de um lançamento (contas a receber). Todo lançamento tem ao menos 1 parcela. Base do crédito em uso do cliente (/venda/formapagto/credito/verificar).';
comment on column pdv.payment_installments.installment_number is 'API: StrParcela "01/03" = lpad(installment_number) || ''/'' || lpad(total).';
comment on column pdv.payment_installments.is_down_payment is 'Parcela de entrada (AtivarEntrada / PrazoDiasEntrada / DataEntradaISO).';
comment on column pdv.payment_installments.term_days is 'API: Prazo (dias).';
comment on column pdv.payment_installments.due_date is 'API: DataVencimento (editável por /venda/formapagto/edit).';
comment on column pdv.payment_installments.document_number is 'API: NumeroDocumento.';
comment on column pdv.payment_installments.document_check_digit is 'API: NumeroDocumentoDigito.';
comment on column pdv.payment_installments.bank_slip_number is 'API: NossoNumero.';
comment on column pdv.payment_installments.status is 'open | paid | cancelled. Formas à vista (dinheiro, cartão, PIX) nascem paid.';
create index payment_installments_open_idx on pdv.payment_installments (sale_payment_id) where status = 'open';

-- Dados de cartão do lançamento (POS ou TEF)
create table pdv.sale_payment_cards (
  sale_payment_id      bigint primary key references pdv.sale_payments (id) on delete cascade,
  entry_mode           text     not null,
  acquirer_id          bigint references pdv.card_acquirers (id),
  card_brand_id        bigint references pdv.card_brands (id),
  card_plan_id         bigint references pdv.card_plans (id),
  dcp_type             smallint,
  brand_name           text,
  nsu                  text,
  authorization_code   text,
  pix_e2e_id           text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint sale_payment_cards_entry_mode_check check (entry_mode in ('pos', 'tef')),
  constraint sale_payment_cards_dcp_type_check check (dcp_type between 1 and 4)
);
comment on table pdv.sale_payment_cards is 'Cartão do lançamento. POS: bloco tef de /venda/formapagto/add (TefPos "1"). TEF: /venda/tef/finalizar-transacao. Leitura: tef.{NSU, Autorizacao, IDAdquirente, CodigoDCP, DescricaoDCP, OperadoraCartao, Adquirente, TefVinculado, CodPixE2E}.';
comment on column pdv.sale_payment_cards.entry_mode is 'pos (maquininha, -1/601) | tef (pinpad, -2/602). API: TefPos "1"/"0".';
comment on column pdv.sale_payment_cards.dcp_type is 'API: CodigoDCP (1 débito, 2 crédito, 3 parc. loja, 4 parc. ADM).';
comment on column pdv.sale_payment_cards.brand_name is 'Bandeira em texto (TEF devolve tef_bandeira sem código). API: OperadoraCartao.';
comment on column pdv.sale_payment_cards.nsu is 'API: NSU (no POS é o CV/DOC/NSU digitado).';
comment on column pdv.sale_payment_cards.authorization_code is 'API: Autorizacao.';
comment on column pdv.sale_payment_cards.pix_e2e_id is 'API: CodPixE2E (tipado, não usado pelo front).';

-- Dados de cheque do lançamento
create table pdv.sale_payment_checks (
  sale_payment_id             bigint primary key references pdv.sale_payments (id) on delete cascade,
  customer_bank_account_id    bigint references pdv.customer_bank_accounts (id),
  check_owner_customer_id     bigint references pdv.customers (id),
  bank_code                   char(3) not null references pdv.banks (code),
  branch                      text    not null,
  branch_check_digit          text,
  account                     text    not null,
  clearing_code               char(3),
  check_number                text    not null,
  c1                          text,
  c2                          text,
  c3                          text,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);
comment on table pdv.sale_payment_checks is 'Cheque do lançamento (formas 2 e 3). API: banco.{CodigoConta, CodigoBanco, Agencia, Digito} + cheque.{C1, Conta, C2, Comp, NumeroCheque, C3, ClienteDonoCH}. Leitura: cheque.{CodigoClienteDonoCH, ClienteDonoCH}.';
comment on column pdv.sale_payment_checks.check_owner_customer_id is 'Dono do cheque (forma 3, cheque de terceiro). API: ClienteDonoCH.';
comment on column pdv.sale_payment_checks.c1 is 'Dígitos C1/C2/C3 do cheque (módulo 11, calculados no front).';

-- Delivery (vinculado ao lançamento 17/103)
create table pdv.sale_deliveries (
  id                       bigint generated always as identity primary key,
  sale_payment_id          bigint not null references pdv.sale_payments (id) on delete cascade,
  sale_id                  bigint not null references pdv.sales (id) on delete cascade,
  store_id                 bigint not null references pdv.stores (id),
  customer_id              bigint not null references pdv.customers (id),
  customer_address_id      bigint not null references pdv.customer_addresses (id),
  delivery_driver_id       bigint references pdv.delivery_drivers (id),
  phone                    text,
  fee                      numeric(14,2) not null default 0,
  amount_tendered          numeric(14,2) not null default 0,
  change_amount            numeric(14,2) not null default 0,
  payment_method_label     text not null,
  notes                    text,
  status                   text not null default 'pending',
  dispatched_at            timestamptz,
  delivered_at             timestamptz,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint sale_deliveries_sale_payment_key unique (sale_payment_id),
  constraint sale_deliveries_values_check check (fee >= 0 and amount_tendered >= 0 and change_amount >= 0),
  constraint sale_deliveries_label_check check (payment_method_label in ('DINHEIRO', 'CARTÃO DE CRÉDITO', 'CARTÃO DE DÉBITO', 'PIX')),
  constraint sale_deliveries_status_check check (status in ('pending', 'dispatched', 'delivered', 'cancelled'))
);
comment on table pdv.sale_deliveries is 'Entrega do delivery, criada pelo bloco delivery de /venda/formapagto/add (formas 17/103). A taxa entra em sales.freight_total; apagar o lançamento apaga a entrega e tira o frete.';
comment on column pdv.sale_deliveries.fee is 'API: TaxaEntrega / ValorEntrega.';
comment on column pdv.sale_deliveries.amount_tendered is 'API: ValorPago.';
comment on column pdv.sale_deliveries.change_amount is 'API: ValorParaTroco.';
comment on column pdv.sale_deliveries.payment_method_label is 'Como o cliente paga na entrega (lista fixa do front). API: FormaPagtoTexto.';
comment on column pdv.sale_deliveries.notes is 'API: Observacao.';
comment on column pdv.sale_deliveries.status is 'pending | dispatched | delivered | cancelled. API: Status / StatusTexto.';
create index sale_deliveries_sale_idx on pdv.sale_deliveries (sale_id);

-- ---------------------------------------------------------------------------------------------
-- Transação TEF
create table pdv.tef_transactions (
  id                   bigint generated always as identity primary key,
  terminal_id          bigint not null references pdv.terminals (id),
  store_id             bigint not null references pdv.stores (id),
  cash_session_id      bigint references pdv.cash_sessions (id),
  sale_id              bigint references pdv.sales (id),
  sale_payment_id      bigint references pdv.sale_payments (id) on delete set null,
  nsu                  text   not null,
  authorization_code   text,
  brand                text,
  acquirer_name        text,
  transaction_type     text   not null,
  installments         smallint not null default 1,
  amount               numeric(14,2) not null,
  origin               text   not null default 'PDV',
  status               text   not null default 'approved',
  payload              jsonb  not null,
  cancel_payload       jsonb,
  approved_at          timestamptz,
  cancelled_at         timestamptz,
  operator_id          bigint references pdv.operators (id),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint tef_transactions_terminal_nsu_key unique (terminal_id, nsu),
  constraint tef_transactions_nsu_check check (nsu ~ '^\d+$'),
  constraint tef_transactions_type_check check (transaction_type in (
    'debit', 'credit', 'credit_installment_merchant', 'credit_installment_issuer')),
  constraint tef_transactions_installments_check check (installments >= 1),
  constraint tef_transactions_amount_check check (amount > 0),
  constraint tef_transactions_status_check check (status in ('pending', 'approved', 'cancelled', 'reversed')),
  constraint tef_transactions_cancelled_check check ((status in ('cancelled', 'reversed')) = (cancelled_at is not null))
);
comment on table pdv.tef_transactions is 'Autorizações TEF (agente Aditum). Gravadas ANTES de virar pagamento (decisoes.md item 7). Rotas /venda/tef/finalizar-transacao, /venda/tef/cancelar-transacao, /venda/tef/reimprimir-comprovante.';
comment on column pdv.tef_transactions.nsu is 'API: tef_nsu. Guardado SEM zeros à esquerda (o legado ora usa padStart(9), ora não): a API normaliza com ltrim(nsu, ''0''). unique (terminal_id, nsu) = idempotência: repetir finalizar-transacao devolve o mesmo pagamento.';
comment on column pdv.tef_transactions.authorization_code is 'API: tef_cod_autorizacao.';
comment on column pdv.tef_transactions.brand is 'API: tef_bandeira.';
comment on column pdv.tef_transactions.transaction_type is 'Vocabulário único: debit | credit | credit_installment_merchant | credit_installment_issuer. API: tef_tipo_transacao DEBITO / CREDITO_AVISTA / CREDITO_PARCELADO_LOJA[_nX] / CREDITO_PARCELADO_ADM[_nX] (as duas grafias do legado mapeiam para cá).';
comment on column pdv.tef_transactions.installments is 'API: tef_qtd_parcelas.';
comment on column pdv.tef_transactions.origin is 'API: origem_venda ("PDV").';
comment on column pdv.tef_transactions.status is 'pending | approved | cancelled | reversed.';
comment on column pdv.tef_transactions.payload is 'JSON íntegro devolvido pelo agente (/v2/charge/authorization), com merchantReceipt e cardholderReceipt. API: tef_payload.';
comment on column pdv.tef_transactions.cancel_payload is 'JSON do cancelamento ({canceled, charge, errors, status}).';
create index tef_transactions_sale_idx on pdv.tef_transactions (sale_id) where sale_id is not null;
create index tef_transactions_unlinked_idx on pdv.tef_transactions (terminal_id) where status = 'approved' and sale_payment_id is null;
comment on index pdv.tef_transactions_unlinked_idx is 'Reconciliação: aprovadas no agente que não viraram pagamento.';

-- Eventos TEF (auditoria do administrativo)
create table pdv.tef_events (
  id                    bigint generated always as identity primary key,
  terminal_id           bigint not null references pdv.terminals (id),
  tef_transaction_id    bigint references pdv.tef_transactions (id),
  nsu                   text,
  event_type            text   not null,
  success               boolean not null default true,
  payload               jsonb,
  operator_id           bigint references pdv.operators (id),
  created_at            timestamptz not null default now(),
  constraint tef_events_type_check check (event_type in (
    'pinpad_activation', 'pinpad_init', 'pinpad_deactivation', 'authorization', 'confirmation',
    'cancellation', 'reversal', 'reprint'))
);
comment on table pdv.tef_events is 'Log de eventos TEF: cancelamento/confirmação/desfazimento do administrativo (POST /tef/eventos, novo na V2), reimpressões (/venda/tef/reimprimir-comprovante) e ativações do pinpad — decisoes.md item 7.';
create index tef_events_terminal_created_idx on pdv.tef_events (terminal_id, created_at desc);
create index tef_events_nsu_idx on pdv.tef_events (nsu) where nsu is not null;

-- ---------------------------------------------------------------------------------------------
-- Comanda
create table pdv.tabs (
  id              bigint generated always as identity primary key,
  store_id        bigint not null references pdv.stores (id),
  number          text   not null,
  status          text   not null default 'open',
  table_number    text,
  customer_name   text,
  opened_at       timestamptz not null default now(),
  closed_at       timestamptz,
  sale_id         bigint references pdv.sales (id),
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint tabs_status_check check (status in ('open', 'closed', 'cancelled')),
  constraint tabs_closed_check check ((status = 'open') = (closed_at is null))
);
comment on table pdv.tabs is 'Comandas. FB: TBL_COMANDA (+ mesa e cliente que no legado ficavam em TBL_MOV_COMANDA). Rota GET /comandas/pdv (status open e deleted_at nulo).';
comment on column pdv.tabs.id is 'API: id (string).';
comment on column pdv.tabs.number is 'FB: TBL_COMANDA.ID_COMANDA. API: numeroComanda.';
comment on column pdv.tabs.status is 'FB: STATUS_COMANDA ''A'' = open.';
comment on column pdv.tabs.table_number is 'FB: TBL_MOV_COMANDA.STR_NUMERO_MESA. API: numeroMesa. Fica na comanda (e não no movimento) para não repetir a duplicação do GROUP BY do legado.';
comment on column pdv.tabs.customer_name is 'FB: TBL_MOV_COMANDA.STR_NOME_CLIENTE. API: nomeCliente.';
comment on column pdv.tabs.opened_at is 'API: tempoAberto = minutos desde min(tab_items.created_at) (ou opened_at sem itens).';
comment on column pdv.tabs.sale_id is 'Venda que recebeu a comanda (importação ainda não existe no front).';
create unique index tabs_open_number_idx on pdv.tabs (store_id, number) where status = 'open' and deleted_at is null;

create table pdv.tab_items (
  id             bigint generated always as identity primary key,
  tab_id         bigint  not null references pdv.tabs (id) on delete cascade,
  line_number    integer not null,
  product_id     bigint  not null references pdv.products (id),
  description    text    not null,
  quantity       numeric(14,3) not null,
  unit_price     numeric(14,2) not null,
  total          numeric(14,2) not null,
  status         text    not null default 'open',
  operator_id    bigint references pdv.operators (id),
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint tab_items_tab_line_key unique (tab_id, line_number),
  constraint tab_items_quantity_check check (quantity > 0),
  constraint tab_items_values_check check (unit_price >= 0 and total >= 0),
  constraint tab_items_status_check check (status in ('open', 'cancelled', 'closed'))
);
comment on table pdv.tab_items is 'Movimentos (itens) da comanda. FB: TBL_MOV_COMANDA. valorTotal = soma de total dos itens open.';
comment on column pdv.tab_items.total is 'FB: TBL_MOV_COMANDA.N_TOTAL_ITEM.';
comment on column pdv.tab_items.created_at is 'FB: TBL_MOV_COMANDA.D_H_MOVIMENTO.';

-- ---------------------------------------------------------------------------------------------
-- NFC-e
create table pdv.nfce_documents (
  id                          bigint generated always as identity primary key,
  sale_id                     bigint   not null references pdv.sales (id),
  store_id                    bigint   not null references pdv.stores (id),
  terminal_id                 bigint   not null references pdv.terminals (id),
  model                       smallint not null default 65,
  series                      integer  not null,
  number                      integer  not null,
  access_key                  char(44) not null,
  status                      text     not null default 'pending',
  environment                 text     not null,
  is_simulated                boolean  not null default false,
  issued_at                   timestamptz not null default now(),
  authorized_at               timestamptz,
  sefaz_status_code           integer,
  sefaz_message               text,
  authorization_protocol      text,
  total_amount                numeric(14,2) not null,
  icms_total                  numeric(14,2) not null default 0,
  recipient_tax_id            text,
  recipient_name              text,
  recipient_email             text,
  delivery_street             text,
  delivery_street_number      text,
  delivery_complement         text,
  delivery_district           text,
  delivery_city_code          integer references pdv.cities (ibge_code),
  delivery_zip_code           char(8),
  print_mode                  text     not null default 'full',
  special_coupon_payment_type char(2) references pdv.nfce_payment_types (code),
  xml                         text,
  cancelled_at                timestamptz,
  cancel_reason               text,
  cancel_protocol             text,
  cancel_xml                  text,
  issued_by_operator_id       bigint references pdv.operators (id),
  cancelled_by_operator_id    bigint references pdv.operators (id),
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),
  constraint nfce_documents_number_key unique (store_id, model, series, number),
  constraint nfce_documents_access_key_key unique (access_key),
  constraint nfce_documents_access_key_check check (access_key ~ '^\d{44}$'),
  constraint nfce_documents_model_check check (model = 65),
  constraint nfce_documents_number_check check (number between 1 and 999999999),
  constraint nfce_documents_status_check check (status in ('pending', 'authorized', 'cancelled', 'rejected')),
  constraint nfce_documents_environment_check check (environment in ('production', 'homologation')),
  constraint nfce_documents_amounts_check check (total_amount >= 0 and icms_total >= 0),
  constraint nfce_documents_recipient_tax_id_check check (recipient_tax_id ~ '^(\d{11}|\d{14})$'),
  constraint nfce_documents_delivery_zip_check check (delivery_zip_code ~ '^\d{8}$'),
  constraint nfce_documents_print_mode_check check (print_mode in ('full', 'summary', 'email', 'none')),
  constraint nfce_documents_authorized_check check (status not in ('authorized', 'cancelled') or (authorized_at is not null and authorization_protocol is not null)),
  constraint nfce_documents_cancelled_check check (
    (status = 'cancelled') = (cancelled_at is not null)
    and (status <> 'cancelled' or char_length(btrim(cancel_reason)) between 15 and 255))
);
comment on table pdv.nfce_documents is 'NFC-e (modelo 65) da venda. Uma linha por tentativa de emissão: rejeitadas ficam como histórico. Rotas /nfce/verificar, /nfce/emitir, /nfce/imprimir, /nfce/cancelar. Itens e pagamentos fiscais vêm da venda (fechada, imutável) e ficam congelados no xml — por isso não há nfce_items/nfce_payments.';
comment on column pdv.nfce_documents.sale_id is 'Vínculo pela chave da venda. API: n_controlecaixa + n_codigocupom.';
comment on column pdv.nfce_documents.series is 'API: serie (de terminals.nfce_series).';
comment on column pdv.nfce_documents.number is 'API: numero_nfce / numero_nfe (de pdv.nfce_number_sequences).';
comment on column pdv.nfce_documents.access_key is 'Chave de acesso de 44 dígitos (DV módulo 11). API: chave_acesso.';
comment on column pdv.nfce_documents.status is 'pending | authorized | cancelled | rejected. ja_emitida = existe linha authorized.';
comment on column pdv.nfce_documents.is_simulated is 'Emitida pelo emissor simulado (chave/protocolo/XML de homologação marcados como simulados — decisoes.md).';
comment on column pdv.nfce_documents.issued_at is 'API: datahora_emissao / data_emissao; tempo_desde_emissao e minutos_desde_emissao derivados.';
comment on column pdv.nfce_documents.sefaz_status_code is 'API: cstat (100 = autorizada, 135 = evento de cancelamento registrado).';
comment on column pdv.nfce_documents.total_amount is 'API: total_nota.';
comment on column pdv.nfce_documents.icms_total is 'API: icms_total_nota (string com vírgula decimal "1,23" na resposta).';
comment on column pdv.nfce_documents.recipient_tax_id is 'CPF/CNPJ do consumidor. API: documento; destinatario = recipient_name.';
comment on column pdv.nfce_documents.recipient_email is 'API: email.';
comment on column pdv.nfce_documents.delivery_street is 'Endereço de entrega (incluir_endereco_entrega). API: endereco, numero, complemento, bairro, cod_cidade, cep.';
comment on column pdv.nfce_documents.print_mode is 'API: tipo_impressao completa (full) | resumida (summary) | email | nenhuma (none).';
comment on column pdv.nfce_documents.special_coupon_payment_type is 'API: fp_cupom_especial (o front manda sempre 0 = nulo).';
comment on column pdv.nfce_documents.cancel_reason is 'API: justificativa (15..255 caracteres).';
create unique index nfce_documents_one_valid_per_sale_idx on pdv.nfce_documents (sale_id) where status in ('pending', 'authorized');
comment on index pdv.nfce_documents_one_valid_per_sale_idx is 'Reenvio do /nfce/emitir (timeout de 60 s no front) não duplica a nota: no máximo uma pendente/autorizada por venda.';
create index nfce_documents_sale_idx on pdv.nfce_documents (sale_id);

select pdv.attach_updated_at_triggers();
