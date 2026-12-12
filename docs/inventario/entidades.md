# Entidades e campos inferidos dos contratos

> Consolidação dos dados que aparecem nos contratos de [`rotas.md`](./rotas.md) e [`tef-local.md`](./tef-local.md), para quem vai
> desenhar o schema Postgres do zero.
> - **Origem FB** = tabela/coluna Firebird **lida em código** `.pas` (`delphi-server/controllers/*.pas`). Quando não há SQL,
>   o nome com prefixo `n_`/`str_`/`d_` vindo da API é provavelmente a coluna FB (inferido).
> - **Nome PG sugerido** segue a convenção do ecossistema EasyFood: schema/tabela/coluna/status **em inglês** (sugestão, não decisão).
> - Tipos: `int`, `num` (decimal), `str`, `bool`, `date`, `ts`, `"S"|"N"` (flag char do legado → `boolean` no PG).

## Diagrama de relações (inferido)
```
store (loja) 1─N terminal 1─N cash_session (controle de caixa) 1─N sale (cupom) 1─N sale_item ─N─1 product ─N─1 unit
                                       │                               │ 1─N sale_payment (lançamento) 1─N receivable_installment (parcela/a receber)
operator 1─N cash_session              │                               │        ├─N─1 payment_method
operator 1─N sale (vendedor/operador)  │                               │        ├─N─1 company_bank_account (conta da empresa)
                                       │                               │        ├─0..1 card data (acquirer, card_brand, card_plan/DCP, tef_transaction)
                                       │                               │        ├─0..1 check data ─N─1 customer_bank_account ─N─1 bank
                                       │                               │        └─0..1 delivery (motoboy=employee, endereço, taxa)
                                       │                               ├─N─1 customer (9-9999 = consumidor)
                                       │                               └─0..1 nfce (nota) ─ cancel events
payment_method ─(-1/-2 virtuais)─ cartão POS/TEF;  nfce_payment_type (tPag) usado pelo cupom especial (7)
customer 1─N customer_address (delivery por telefone) ; state 1─N city
operator ─N─1 access_level ; operation (26 = liberação de crédito) ─ access rules ; release_authorization (log)
command (comanda) 1─N command_movement
```

---

## 1. Operador (usuário do PDV)
| Campo API | Tipo | Origem FB | Nome PG sugerido | Notas |
|---|---|---|---|---|
| `codigoOperador` / `n_codigooperador` / `codigo_operador_digitado` | int | `TBL_OPERADOR.N_CODIGOOPERADOR` | `operators.code` | digitado no login (teclado numérico) |
| `nomeOperador` / `str_nome` | str | `TBL_OPERADOR.STR_NOMEOPERADOR` | `operators.name` | |
| `foto` | str base64 | `TBL_OPERADOR.STR_FOTO` | `operators.photo_url` | base64 na API |
| senha | str | `TBL_OPERADOR.STR_SENHA` = `UPPER(MD5(senha))` | `operators.password_hash` | migrar para bcrypt/argon2; aceitar MD5 legado na transição (inferido) |
| ativo | "S"/"N" | `TBL_OPERADOR.STR_ATIVO` | `operators.is_active` | inativo → 403 |
| `str_codigocartao` | str | (inferido) | `operators.badge_code` | crachá/cartão; tipado, não usado |
| `str_desativar_dupla_liberacao` | "S"/"N" | (inferido) | `operators.skip_double_release` | |
| nível de acesso: `codigo_nivel_acesso`, `str_descr_nivel_acesso` | int, str | (inferido) | `access_levels(code, description)` | |

Sessão/token: `{codigoOperador, nomeOperador, exp(8h), iat}` (`AuthController.pas:61-72`).

## 2. Loja
| Campo API | Tipo | Origem FB | PG | Notas |
|---|---|---|---|---|
| `codigoLoja` / `codigo_loja` / `CodigoLoja` / `DeliveryCodigoLoja` | int | `TBL_LOJA.N_CODIGOLOJA` | `stores.code` | |
| `razaoSocial` | str | `TBL_LOJA.STR_RAZAOSOCIAL` | `stores.legal_name` | |
| `cnpj` | str (formatado?) | `TBL_LOJA.STR_CNPJ` | `stores.tax_id` | também vai no `pinpad_body.cnpj` |
| loja local | "S"/"N" | `TBL_LOJA.STR_LOJALOCAL` | — | no PG: loja vem do terminal |
| `estado`, `cidade`, `codigocidade`, `cep` | str | (inferido; não no `.pas`) | `stores.state`, `city_name`, `city_code` (IBGE), `zip_code` | defaults de UF/cidade |
| config TEF: `aditum_token`, `activationCode`, `titulo_solucao_tef`, `modelo_tef`, `applicationName/Version` | str | (inferido) | `store_tef_settings` / por terminal | segredo |

## 3. Terminal (PDV físico)
| Campo API | Tipo | Origem FB | PG | Notas |
|---|---|---|---|---|
| `terminal.codigo` / `codigo_terminal` / `cod_terminal` / `codigoTerminal` | int | `TBL_CADASTROTERMINAL.N_CODIGOTERMINAL` | `terminals.code` | |
| `terminal.nome` | str | `TBL_CADASTROTERMINAL.STR_DESCRICAO` | `terminals.name` | o Delphi acha o terminal pelo nome configurado no servidor |
| `leitor_biometrico_terminal` | "S"/"N" | (inferido) | `terminals.has_biometric_reader` | sempre "N" no front |

## 4. Caixa / sessão de caixa (controle de caixa)
| Campo API | Tipo | Origem FB | PG | Notas |
|---|---|---|---|---|
| `n_controlecaixa` / `N_ControleCaixa` | int | `TBL_CONTROLECAIXA.N_CONTROLECAIXA` | `cash_sessions.code` | id da sessão |
| tipo de controle | char `'V'` | `TBL_CONTROLECAIXA.STR_TIPOCONTROLE` | `cash_sessions.kind` | 'V' = venda (inferido) |
| terminal | int | `TBL_CONTROLECAIXA.N_CODIGOTERMINAL` | `terminal_id` | |
| operador | int | `TBL_CONTROLECAIXA.N_CODIGOOPERADOR` | `operator_id` | usado como operador/vendedor da venda |
| abertura | date | `TBL_CONTROLECAIXA.D_ABERTURA` | `opened_at` | "aberto" ⇔ `d_abertura = hoje` |
| fechamento | date | `TBL_CONTROLECAIXA.D_FECHAMENTO` | `closed_at` | |
| supervisor fechamento | int | `TBL_CONTROLECAIXA.N_SUPERVISORFECHAMENTO` | `closed_by_supervisor_id` | |
| `suprimentoInicial` | num | (inferido) | `cash_movements(kind='opening_float')` | |
| `saldoAnterior`, `proximoControleCaixa`, `dataHoraServidor` | num, int, str | (inferido) | derivados | |
| `dataAbertura`, `horaAbertura` | str | (inferido) | `opened_at` | |
| `status`: `aberto` | bool | derivado | `status: open/closed` | |

Sangria/suprimento/fechamento: só itens de menu sem tela (`AppSidebar.tsx:41-45`) — fora do contrato atual.

## 5. Venda (cupom)
| Campo API | Tipo | Origem FB | PG | Notas |
|---|---|---|---|---|
| `n_codigocupom` / `N_CodigoCupom` | int | `TBL_VENDACUPOM.N_CODIGOCUPOM` | `sales.number` | sequência `MAX+1` por caixa |
| `str_codigocupom` | str `"000001"` | `TBL_VENDACUPOM.STR_CODIGOCUPOM` | derivado | |
| `n_controlecaixa` | int | `TBL_VENDACUPOM.N_CONTROLECAIXA` | `cash_session_id` | PK natural (caixa, cupom) |
| `d_data` / `D_Data` | ts | `TBL_VENDACUPOM.D_DATA` | `sales.created_at` | |
| operador | int | `N_CODIGOOPERADOR` | `operator_id` | |
| `vendedor.codigo` / `N_CodigoVendedor`, `NomeVendedor` | int, str | `N_CODIGOVENDEDOR` | `seller_id` | menu "Lançar vendedor" sem tela |
| terminal | int | `N_CODIGOTERMINAL` | `terminal_id` | |
| cliente `codigo`/`STR_CodigoCliente`, `nome`/`STR_Cliente`, `STR_DoctoCliente`, `STR_PreferenciaCliente` | str | `STR_CODIGOCLIENTE` (+ join) | `customer_id`; `preference` ('E' = e-mail) | default `9-9999` CONSUMIDOR |
| estornada | "S"/"N" | `STR_ESTORNADO` | `status: open/finished/canceled` | |
| `STR_SENDO_ALTERADO` | 'A' | FB | `status` | 'A' = aberta/em alteração (inferido) |
| `N_OPERACAO` | int (1) | FB | `operation_type` | |
| desc/acrés geral: `n_desc_acre_porc_geral`, `n_desc_acre_dinh_geral`, `str_tipo_desconto` ("%"/"R$") | num, str | `N_DESC_ACRE_PORC_GERAL`, `N_DESC_ACRE_DINH_GERAL`, `N_DESC_ACRE_PORC`, `N_DESC_ACRE_DINH` | `discount_percent`, `discount_amount`, `discount_type` | sinal: negativo=desconto, positivo=acréscimo |
| totais (`total_bruto`, `total_liquido`, `total_custo`, `total_outros_receb`, `qtd_itens`, `qtd_mercadorias`) | num/int | muitas colunas `N_TOTAL_*`, `N_LUCRO_TOTAL`, `N_DINHEIRO`, `N_CARTAO`, `N_CHEQUE`, `N_DUPLICATA`, `N_TROCO`, `N_TOTAL_FRETE`, ... (`VendaController.pas:150-167`) | colunas de total ou view | `total_liquido` = a pagar |
| desc. por tipo: `desc_acre_porc_prod/serv`, `desc_acre_dinh_prod/serv` | num | (inferido) | `sale_totals` | produto vs. serviço |
| outras flags FB do insert | — | `STR_EXECUTADO_BAIXA_ESTOQUE`, `STR_BAIXA_ESTOQUE`, `STR_ARREDONDA_TRUNCA='T'`, `STR_TABELA='1'`, `STR_PRECO_TABELA_VENDA`, `N_TAXA_COMANDA_PORC`, `N_TAXA_PORC`, `N_TAXA_VALOR`, `STR_MOV_ESTOQUE_FISCAL`, `STR_NUMERO_ECF`, `STR_NOME_USUARIO`, `STR_LANCAR_ABATIMENTO_CREDITO` | decidir quais migram | tabela de preço "1", arredonda/trunca, taxa de serviço |
| cancelamento: `motivo_cancelamento`, `n_codigooperador_liberacao` | str(15..300), int | (inferido) | `sale_cancellations(reason, released_by)` | |
| orçamento: `n_controleorcamento`, `n_codigoorcamento`, `n_itemorcamento` | int | (inferido) | — | sempre 0 no PDV; herança do ERP |

## 6. Item da venda
| Campo API | Tipo | Origem FB | PG |
|---|---|---|---|
| `n_itemproduto` | int | (inferido, tabela de itens do cupom) | `sale_items.line_number` |
| `n_codigoproduto` | int | | `product_id` |
| `str_codigoproduto` | str (cód. barras/interno) | `TBL_PRODUTO.STR_CODIGOPRODUTO` | `product_code` (snapshot) |
| `str_descricao` | str | | `description` (snapshot) |
| `quantidade` | num | | `quantity` |
| `preco_unitario_bruto`, `preco_unitario_liquido` | num | | `unit_price_gross`, `unit_price_net` |
| `total_item_bruto`, `total_item_liquido` | num | | `total_gross`, `total_net` |
| `desconto`, `acrescimo` | num | | `discount_amount`, `surcharge_amount` (rateio do geral) |
| `str_estornado` | "S"/"N" | | `is_voided` |
| `str_ncm` / `ncm` | str 8 dígitos | | `ncm` (snapshot fiscal) |
| `n_totalitem` | num | | = `total_net` |
| `foto_base64` | str | banco MIDIAS | não persistir no item |

## 7. Produto e unidade
| Campo API | Tipo | Origem FB | PG |
|---|---|---|---|
| `codigoProduto` | int | `TBL_PRODUTO.N_CODIGOPRODUTO` | `products.code` |
| `codigoBarras` | str | `TBL_PRODUTO.STR_CODIGOPRODUTO` | `products.barcode` |
| `descricao` | str | `TBL_PRODUTO.STR_DESCRICAO` | `products.name` |
| `precoVenda` | num | `TBL_PRODUTO.N_PRECOVENDA` | `products.price` |
| unidade | int → str | `TBL_PRODUTO.N_CODIGOUNIDADE` → `TBL_UNIDADE.N_CODIGOUNIDADE/STR_UNIDADE` | `units(code, symbol)` |
| excluído | "S"/"N" | `TBL_PRODUTO.STR_EXCLUIDO` | `deleted_at` |
| mostrar no PDV | "S"/"N" | `TBL_PRODUTO.STR_MOSTRAR_NO_PDV` | `show_on_pos` |
| foto | blob | **outro banco** `MIDIAS.TBL_PRODUTO.FOTO_PRODUTO` | `product_media` / storage |
| NCM | str | (inferido) | `products.ncm` (corrigível por `/nfce/corrigir-ncm`) |

## 8. NCM (tabela fiscal)
`ncm_informado`, `ncm_formatado` ("9999.99.99"), `existe_no_cadastro` (bool), `ativo` (bool), `vigencia_fim` (date), `mensagem` → PG `ncm_codes(code, description, valid_until, is_active)` (inferido).

## 9. Forma de pagamento
| Campo API | Tipo | PG | Notas |
|---|---|---|---|
| `codigoFormaPagto` / `N_Cod_FormaPagto` / `n_cod_forma_pagto` | int | `payment_methods.code` | |
| `descricao` / `STR_DescFormaPagto` | str | `name` | "DINHEIRO" e "PIX" identificados por texto |
| `permitir_troco` | "S"/"N" | `allows_change` | |
| `ativa_cliente_venda` | "S"/"N" | `requires_customer` | cliente ≠ 9-9999 |
| `ativa_forma_cad` | bool | `locks_installments` | trava entrada/parcelas |
| prazo padrão, qtde parcelas | int | `default_term_days`, `default_installments` | de `/venda/formapagto/prazo` |
| `tef_pos` | int (1 POS / 0 TEF) | `card_entry_mode` | |
| preferências: `favorito`, `escondido`, `ordem` | "S"/"N", int | `payment_method_preferences(terminal_id, operator_id, method_id, is_favorite, is_hidden, sort_order)` | |

**Mapa de códigos usado pelo front** (`CheckoutScreen.tsx:511-638`, `ParcelamentoDialog.tsx:85-98`):
| Código | Significado | Fluxo no front |
|---|---|---|
| 1 | Dinheiro | modal de valor / botão "R" |
| 2 | Cheque | Parcelamento + dados de cheque |
| 3 | Cheque de terceiro | idem + dono do cheque (cliente) |
| 4 | (forma com conta bancária obrigatória — boleto/depósito, inferido) | Parcelamento |
| 6 | Cartão (lançado; usado no teste de "é cartão" ao excluir) | — |
| 7 | Cupom especial | `CupomEspecialDialog` → `FormaPagtoCupomEspecial` |
| 17, 103 | Delivery / receber na entrega | `DeliveryDialog` |
| 104 | PIX (default se "PIX" não vier com código) | cai no Parcelamento (sem QR) |
| 601 (= -1 da API) | Cartão POS (manual) | `CartaoPOSDialog` |
| 602 (= -2 da API) | Cartão TEF (pinpad) | `CartaoTEFDialog` |
| demais (9, 10, 12, 13, …) | prazo/crediário/boleto | consulta prazo → Parcelamento |

## 10. Pagamento lançado (lançamento) e parcela (a receber)
| Campo API | Tipo | PG |
|---|---|---|
| `N_ItemFormaPagto` / `n_itemformapagto` | int | `sale_payments.line_number` |
| `N_CodigoAReceber` / `n_codigoareceber` | str | `receivables.code` (agrupa parcelas) |
| `Valor` / `valor` | num | `amount` |
| `ItemParcela`, `StrParcela` ("01/03") | int, str | `receivable_installments.number`, label |
| `Prazo` / `PrazoDias` / `prazodias` | int (dias) | `term_days` |
| `DataVencimento` | ts | `due_date` |
| `NumeroDocumento`, `NumeroDocumentoDigito`, `NossoNumero` | str | `document_number`, `document_check_digit`, `bank_slip_number` |
| entrada: `AtivarEntrada`, `PrazoDiasEntrada`, `DataEntradaISO` | bool, int, ts | `down_payment_*` |
| `ManterMesmoDiaMes` | bool | `keep_same_day_of_month` (só com prazo 30) |
| `CodContaBancaria` | int | `company_bank_account_id` |
| troco | num | `change_amount` (hoje calculado pelo servidor — inferido) |
| cupom especial: `FormaPagtoCupomEspecial` | int (código tPag) | `nfce_payment_type_override` |

## 11. Conta bancária da empresa
`codigo_contabanco` (int), `descricao_completa` (str) → `company_bank_accounts`. Também `n_codigocontabanco` no plano de cartão (conta de crédito da adquirente).

## 12. Banco
`str_codigobanco` (str, FEBRABAN "001"), `str_nomebanco` → `banks(code, name)`.

## 13. Conta bancária do cliente (cheque)
| Campo API | PG |
|---|---|
| `codigo_contabanco` (int), `str_codigoconta` (str, chave usada no delete e em `CodigoConta`) | `customer_bank_accounts.id`, `code` |
| `str_codigobanco`, `str_nomebanco` | `bank_id` |
| `str_agencia`, `str_agencia_digito` | `branch`, `branch_check_digit` |
| `str_conta`, `str_conta_digito` | `account`, `account_check_digit` |
| `str_comp` (default "018"), `str_c1` | `clearing_code`, `c1` |
Cheque no pagamento: `C1`, `Conta`, `C2`, `Comp`, `NumeroCheque`, `C3`, `StatusConta` (INSERT/UPDATE/BROWSE), `ClienteDonoCH` → `sale_payment_checks`.
Dígitos C1/C2/C3 e dígito da agência calculados no front (módulo 11 — `ParcelamentoDialog.tsx:270-303`).

## 14. Cartão: adquirente, bandeira, plano (DCP), transação TEF
| Entidade | Campos API | PG |
|---|---|---|
| Adquirente | `str_id` (str), `str_adquirente`, `str_padrao` ("S"/"N") | `card_acquirers(id, name, is_default)` |
| Bandeira (operadora) | `n_codigoopcartao` (string numérica), `str_descricao` | `card_brands(code, name, acquirer_id)` |
| Plano (DCP) | `n_codigodcp` (1 débito, 2 crédito, 3 parc. loja, 4 parc. ADM), `str_descricaodcp`, `n_parcela`, `n_tarifa`, `n_tipo_calculo_d_pgto`, `n_dias_pagto`, `n_codigocontabanco` (todos string na API) | `card_plans(acquirer_id, brand_id, dcp_type, installments, fee_percent, settlement_calc_type, settlement_days, bank_account_id)` |
| Dados do cartão no pagamento | `TefPos` ("1" POS / "0" TEF), `NSU`, `Autorizacao`, `IDAdquirente`, `CodigoDCP`, `CodigoOpCartao`; leitura: `DescricaoDCP`, `OperadoraCartao`, `Adquirente`, `TefVinculado`, `CodPixE2E` | `sale_payment_cards` |
| Transação TEF | `tef_nsu`, `tef_cod_autorizacao`, `tef_bandeira`, `tef_tipo_transacao`, `tef_qtd_parcelas`, `valor`, `origem_venda` ("PDV"), `tef_payload` (JSON completo do agente, com comprovantes), `transacao_aprovada`; cancelamento: `canceled`, `cancelationDateTime` | `tef_transactions(nsu UNIQUE, ..., payload jsonb, status: approved/canceled/pending)` |

## 15. Cliente
| Campo API (variantes por rota) | PG |
|---|---|
| `codigo_cliente` / `codigoCliente` / `STR_CodigoCliente` / `str_codigocliente` / `CodigoCliente` (str, formato "N-NNNN", ex. `9-9999`) | `customers.code` |
| `nome_cliente` / `razao_nome` / `fantasia_conjunta` / `nome` / `NomeCliente` | `legal_name`, `trade_name` |
| `documento` / `cnpj_cpf` / `tipo_docto` / `fisico_juridico` ("F"/"J") | `tax_id`, `person_type` |
| `ie_rg` | `state_registration` |
| endereço: `endereco`, `numero`/`end_numero`, `bairro`, `complemento`, `cep`, `codigo_cidade`/`codigoCidade`, `cidade`, `estado` | `customer_addresses` (N por cliente — delivery) |
| `fone1`, `fone2`, `fone3`, telefone do delivery | `customer_phones` |
| `status_cliente`, `ativo_inativo` ("ATIVO"), excluído | `status`, `is_active`, `deleted_at` |
| crédito: `credito`, `status_credito` (L liberado, N negativado, B bloqueado, I inativo) | `credit_limit`, `credit_status` |
| `obs`, `cliente_desde` | `notes`, `customer_since` |
| `deconto_a_vista`, `deconto_a_prazo` | `cash_discount_percent`, `term_discount_percent` |
| `preferencia` ('E' e-mail) | `receipt_preference` |
| veículo: `placa_veiculo`, `marca_modelo` (só filtro) | fora do escopo do PDV (inferido) |

## 16. Delivery
`TaxaEntrega`, `ValorPago`, `ValorParaTroco`, `CodigoMotoboy`, `Observacao`, `FormaPagtoTexto` (DINHEIRO/CARTÃO DE CRÉDITO/CARTÃO DE DÉBITO/PIX — fixas no front), `StatusCliente` (INSERT/EDIT/BROWSE), endereço de entrega, `Telefone`, `CodigoLoja`; leitura extra: `Entrega`, `ValorEntrega`, `NomeMotoboy`, `TotalFrete`, `Status`, `StatusTexto` → `sale_deliveries(sale_id, customer_address_id, courier_id, fee, amount_tendered, change_amount, payment_method_label, notes, status)`.

## 17. Motoboy
`codigoFuncionario` (int), `nomeCompleto` (str) → `employees` com papel entregador (inferido).

## 18. Comanda
| Campo API | Origem FB | PG |
|---|---|---|
| `id`, `numeroComanda` (str) | `TBL_COMANDA.ID_COMANDA` | `commands.number` |
| status | `TBL_COMANDA.STATUS_COMANDA='A'`, `STR_EXCLUIDO='N'` | `status`, `deleted_at` |
| `numeroMesa` | `TBL_MOV_COMANDA.STR_NUMERO_MESA` | `table_number` |
| `nomeCliente` | `TBL_MOV_COMANDA.STR_NOME_CLIENTE` | `customer_name` |
| `valorTotal` | `SUM(TBL_MOV_COMANDA.N_TOTAL_ITEM)` | soma de `command_items.total` |
| `tempoAberto` (min) | `MIN(TBL_MOV_COMANDA.D_H_MOVIMENTO)` | `opened_at` |
| vínculo | `TBL_MOV_COMANDA.COMANDA`, `STATUS_COMANDA` | `command_items.command_id` |
No EasyFood atual já existem comandas no PG (`command` schema) — avaliar reuso (inferido).

## 19. NFC-e
| Campo API | PG |
|---|---|
| `n_controlecaixa`, `n_codigocupom` (vínculo com a venda) | `nfce_documents.sale_id` |
| `numero_nfce` / `numero_nfe`, `serie`, `modelo` (65) | `number`, `series`, `model` |
| `chave_acesso` (44) | `access_key` |
| `datahora_emissao`, `data_emissao` | `issued_at` |
| `cstat` | `sefaz_status_code` |
| `total_nota` (num), `icms_total_nota` (string "1,23") | `total_amount`, `icms_total` |
| `destinatario`, `documento`, `email`, `nome_cliente`, endereço de entrega | `recipient_*` |
| `tipo_impressao` (completa/resumida/email/nenhuma) | `print_mode` |
| `alerta_certificado`, certificado vencido (statusCode 403) | `store_certificates(valid_until)` |
| cancelamento: `justificativa` (15..255) | `nfce_events(type='cancel', reason, protocol)` |
| meios fiscais: `str_codigo_formapgto`, `str_formapgto` | `nfce_payment_types(code, name)` (tPag) |

## 20. Senha de liberação
`codigo_operacao` (26 = liberação de crédito), `observacao_senha`, `precisa_senha`, `tipo_senha`, `ativaduplliberacao`, `etapa` (1/2), `autorizado`, `cod_operador_autorizador` → PG `protected_operations(code, name, access_level_id, double_release)` + `release_authorizations(operation_code, sale_id, requested_by, authorized_by_1, authorized_by_2, created_at)` (inferido; o legado não registra a liberação no pagamento).

## 21. UF e cidade
- UF: `codigo` (int, IBGE), `sigla`, `nome` → `states`.
- Cidade: `str_codigocidade` (str, IBGE 7 dígitos — inferido), `str_estado`, `str_cidade`, `str_cep` → `cities`.

## 22. Preferências de UI (só localStorage)
`discountDialog_type`, `discountDialog_isDiscount`, `formas-pagamento-preferencias` (espelho da API) — não exigem tabela.
