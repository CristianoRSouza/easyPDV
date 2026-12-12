# API — módulos do API-2 (onda B)

Módulos `venda`, `pagamento` e `tef` em `apps/api/src/modules/`.
Contratos: `@easypdv/shared` (nenhum contrato foi editado). Convenções: `api-convencoes.md`.

## Rotas implementadas (todas sob `/api`, com token do operador)

| Rota | Módulo | Família | HTTP OK | Observação |
|---|---|---|---|---|
| POST `/venda/nova` | venda | A | **201** | Uma venda aberta por caixa (409 se já houver). Cupom de `update cash_sessions set last_sale_number = … returning`. Cliente = consumidor final (`9-9999`). |
| POST `/venda/aberta` | venda | C | 200 | Corpo `{N_ControleCaixa}`. Sem venda: `venda.Success:false`, `StatusCode:404`, `Header.N_CodigoCupom:0`, `Itens:[]`, `totais:null`. |
| POST `/venda/item/add` | venda | B | 200 | Produto pelo código. Recalcula os totais na mesma transação. |
| PUT `/venda/item` | venda | B | 200 | Altera a quantidade ou estorna o item. O estorno passa por `registrarUso` (operação 31). |
| PUT `/venda/desconto` | venda | C' | 200 | `%` ou `R$`, desconto ou acréscimo; 0 remove. Acima do teto do nível do operador → `registrarUso` (operação 32). |
| POST `/venda/estornar` | venda | B | 200 | Motivo obrigatório (15–300 caracteres). Grava operador e liberador (`registrarUso`, operação 30). 409 com NFC-e válida ou TEF aprovado. |
| POST `/venda/cliente/atualizar` | venda | B-data | 200 | 409 se a venda já tem pagamentos e o cliente muda. |
| POST `/venda/finalizar` | venda | C | 200 | **Nova.** Idempotente: venda já fechada → 200 com `msgerro:"Venda já estava finalizada."`. 409 se estornada, sem itens ou com pagamento faltando. |
| GET `/venda/formapagto?n_controlecaixa=&n_codigocupom=` | pagamento | C | 200 | Uma linha por parcela. `ItemParcela` = número do lançamento na venda. |
| POST `/venda/formapagto/add` | pagamento | C | 200 | Ver "Regras de pagamento". |
| POST `/venda/formapagto/delete` | pagamento | C | 200 | 409 se o pagamento tem TEF aprovado. Lançamento que um cancelamento TEF já tirou (mesmo `n_codigoareceber`) → 200 (paridade com o legado). |
| POST `/venda/formapagto/edit` | pagamento | C | 200 | Edita valor e vencimento. 400 para dinheiro; 409 para TEF aprovado. Forma a prazo: mesma avaliação de crédito do add (o valor antigo do próprio lançamento sai do crédito em uso); acima do limite consome a liberação 26 (`id_liberacao` opcional; sem ela e sem nível → 403). |
| POST `/venda/formapagto/prazo` | pagamento | C | 200 | Prazo padrão: do cliente, ou travado no cadastro da forma. |
| POST `/venda/formapagto/credito/verificar` | pagamento | C | 200 | Situação de crédito do cliente (códigos 0–6) e se precisa de liberação 26. |
| POST `/venda/tef/ativar-pinpad` | tef | C | 200 | Configuração do terminal, senão a da loja. 404 sem configuração. O token não vai para o log. |
| POST `/venda/tef/finalizar-transacao` | tef | C | 200 | Idempotente por `(terminal, NSU)`. A autorização é gravada antes do pagamento. |
| POST `/venda/tef/cancelar-transacao` | tef | C | 200 | Aprovada → `cancelled` e, com a venda aberta, o pagamento sai da venda (totais recalculados). Venda fechada → registra e responde 409 (não reabre). Responde `transacao_aprovada:false`. |
| POST `/venda/tef/reimprimir-comprovante` | tef | C | 200 | Usa as vias do payload ou as gravadas. Erro traz também `reimpressao_ok:false`. |
| POST `/tef/eventos` | tef | C | 200 | **Nova.** Grava em `tef_events` e atualiza o status da transação. `id_evento` vem como string. |

Todo POST responde 200 (`@HttpCode(200)`), exceto `/venda/nova`, que responde 201 como no legado. Os erros seguem a
família da rota (`venda/http/envelope.ts`). Erro inesperado → 500 `"Erro interno no servidor do PDV."`.

## Contratos para outros módulos

- `VendaService.finalizar(tx, { sessao, cashSessionId, saleNumber })` → `{ saleId, jaEstavaFechada, … }`. Assinatura
  exata de `api-convencoes.md`. **Não confere o terminal da sessão**: quem chama (API-3/NFC-e) já resolveu a venda.
- `VendaLeituraService.obterParaFiscal(tx, cashSessionId, saleNumber)` — valores em centavos. Dois detalhes:
  - `customer` é `null` para o consumidor final.
  - `customer.code` é `number|null` no contrato, mas o código do cliente é texto (`"1-0001"`). Por isso preenchi `code` com o
    **id interno** (`customers.id`) e acrescentei `codeText` (opcional). Também acrescentei `surchargeCentavos`
    (opcional) por item. As duas adições são compatíveis.
- `LiberacaoService.registrarUso` (API-1): o retorno `releasedByOperatorId` é o **id interno** de `pdv.operators`
  e é gravado assim em `sales.cancel_released_by_operator_id`.
- Impressão do comprovante TEF: token `IMPRESSORA` (API-3), com título `COMPROVANTE TEF NSU <nsu>`.

## Regras

**Venda**
- Os totais são recalculados **em centavos** na mesma transação de cada operação (`TotaisVendaService`).
- Desconto e acréscimo gerais são rateados pelos itens pelo maior resto. Limites:
  - desconto % > 100 → 400;
  - acréscimo % > 1000 → 400;
  - desconto em R$ maior que o bruto → 400;
  - venda sem itens → 400.
- Venda fechada ou estornada não aceita alteração (409). Venda de outro terminal → 404. Caixa de outro terminal → 400.
- O operador do caixa é o operador e o vendedor da venda.

**Pagamento**
- O troco só vale para formas que permitem troco. Lançar acima do saldo numa forma sem troco → 409.
- Formas com `requires_customer` (crediário, cheque…) recusam o consumidor final (400).
- Parcelas:
  - com entrada, o total é 1 + N parcelas;
  - o primeiro vencimento é a `DataVencimento` informada ou hoje + prazo;
  - o intervalo é o prazo (30 se o prazo for 0);
  - os centavos que sobram vão para as primeiras parcelas;
  - `ManterMesmoDiaMes` só vale com prazo 30.
- Dinheiro, PIX, cartão, cupom especial, vale e depósito nascem com a parcela **paga**. As demais nascem **em aberto**.
- Crédito do cliente:
  - limite contra as parcelas em aberto das formas que exigem cliente;
  - bloqueado, negativado ou acima do limite → `registrarUso` com a operação 26 (com `id_liberacao` quando o front manda);
  - cliente inativo → recusado, sem opção de liberação.
- Cartão POS (sem TEF) gera 1 parcela paga e a linha de cartão. `card_tef` por esta rota → 400 (só pelo pinpad).
- Cheque cria ou atualiza a conta do cliente (`CH…`) e grava o cheque.
- Delivery:
  - cria o cliente e o endereço quando preciso e troca o cliente da venda;
  - o valor lançado é `Valor + TaxaEntrega`, e a taxa entra como frete (`other_receipts_total`);
  - excluir o pagamento tira o frete.

**TEF**
- O NSU é gravado sem zeros à esquerda: `000123` e `123` são a mesma transação.
- O tipo aceita os dois vocabulários do legado. tPag: débito `04`, o resto `03`.
- `finalizar-transacao` roda em duas transações:
  1. Grava a autorização (`on conflict (terminal_id, nsu) do nothing`).
     - Já vinculada a esta venda → sucesso idempotente.
     - Vinculada a outra venda → 409.
     - Cancelada → 409.
     - Valor diferente do gravado → 409. O pagamento usa sempre o valor da autorização gravada.
  2. Trava a venda e cria o pagamento (forma 6 `CARTAO`, 1 parcela paga, linha de cartão com `entry='tef'`), depois vincula.
     - Se o passo 2 falha (venda fechada, valor acima do saldo…), a autorização **fica gravada, sem pagamento**, e a
       mensagem diz `"A autorização TEF (NSU x) ficou registrada para conciliação."`.
- `cancelar-transacao` sem transação prévia e com `valor > 0` grava a autorização já cancelada. Sempre registra o
  evento `cancellation`. Com `tef_payload.canceled === false` só registra o evento (sem sucesso), sem mudar status.
- Cancelamento/desfazimento (`cancelar-transacao` ou `/tef/eventos` `CANCELAMENTO`/`DESFAZIMENTO` com sucesso) tira o
  pagamento da venda aberta (apaga a linha de `sale_payments`, recalcula os totais) — decisoes.md item 7. O evento guarda
  `pagamento_removido`; o `/venda/formapagto/delete` seguinte do front legado responde sucesso. Venda fechada: não reabre;
  evento com `venda_fechada: true`, e o `cancelar-transacao` responde 409.
- `/tef/eventos`: `CANCELAMENTO`, `CONFIRMACAO`, `DESFAZIMENTO`, `REIMPRESSAO`, `CARGA_TABELAS` e `DESATIVACAO`. Os
  eventos de transação exigem NSU (400 sem NSU).

## Desvios em relação ao legado (e por quê)

| Desvio | Motivo |
|---|---|
| `str_codigoproduto` = `String(products.code)` | O legado misturava id e código. O front só exibe. |
| `preco` em `PUT /venda/item` é ignorado | O preço vem do cadastro. Aceitar preço do cliente abria fraude. |
| Operador e vendedor = operador do caixa | O token pode ser de quem só liberou. A venda é do caixa. |
| `/venda/finalizar` de venda fechada → 200 (idempotente) | O comentário do contrato no shared diz 409, mas o contrato entre módulos (API-3) exige `jaEstavaFechada`. Prevaleceu o contrato entre módulos. |
| Excluir ou editar pagamento com TEF aprovado → 409 | Evita estorno financeiro sem estorno no adquirente. |
| Trocar o cliente com pagamentos lançados → 409 | Crédito e parcelas já foram validados contra o cliente anterior. |
| Estornar com NFC-e válida ou TEF aprovado → 409 | Cancelar a nota ou a transação antes (ordem fiscal e financeira). |
| Teto de desconto e limite de crédito não bloqueiam; chamam `registrarUso` | Decisão 8 (`decisoes.md`): a liberação é registrada pela API, não decidida pelo front. |
| Editar um lançamento com várias parcelas redistribui valores e desloca os vencimentos | O legado editava parcela a parcela e deixava a soma inconsistente. |
| Delivery: valor lançado = valor + taxa | Mantém pago = total, já que a taxa entra no total como frete. |
| Sem `FoiInformado`, vale a data do servidor | Não confia no relógio do PDV. |

## Testes

```
cd apps/api
npx tsc --noEmit
npx vitest run src/modules/venda src/modules/pagamento src/modules/tef   # 6 arquivos, 69 testes
```

- Domínio, sem banco: `calculo-venda.test.ts`, `pagamento-dominio.test.ts`, `tef.test.ts`.
- Serviços contra o `easypdv_test`, com os terminais **201–229** da faixa do API-2:
  - `venda.service.test.ts`
  - `pagamento.service.test.ts`
  - `tef.service.test.ts`
- `LiberacaoService` é substituída por um dublê (`venda/test-util/cenario.ts`) que devolve o id interno, como o real.
  A impressora é um dublê que guarda as chamadas.

## Roteiro curl

Executado em 2026-12-10 contra o `easypdv_test`, na porta 8892, no terminal 250 com o operador 1. Tudo passou:

- Venda 1: 64,53 → R$ 10 em dinheiro + crediário 18,18/18,18/18,17. `finalizar` duas vezes → a 2ª devolve
  `"Venda já estava finalizada."`.
- Venda 2: o mesmo NSU duas vezes gerou **uma** transação e **um** pagamento. O estorno foi recusado com o TEF
  aprovado. Depois de `cancelar-transacao`, o estorno passou e gravou o liberador. `finalizar` da venda estornada → 409.

Pré-requisitos:
- caixa aberto no terminal do token;
- `TOKEN` de `/api/auth/login` (com `codigo_terminal`) ou de `new TokenService().emitir({...})`;
- `CS` = `n_controlecaixa`.

```bash
#!/usr/bin/env bash
# Uso: TOKEN=... CS=<id do caixa aberto> ./roteiro.sh   (precisa de curl e node)
set -u
API=${API:-http://localhost:8892/api}
H=(-s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json")
j() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const o=JSON.parse(s);console.log(process.argv[1].split(".").reduce((a,k)=>a?.[k],o))})' "$1"; }
passo() { echo; echo "=== $1"; }
req() { local m=$1 r=$2 b=${3:-}; local out; out=$(curl "${H[@]}" -X "$m" "$API$r" ${b:+-d "$b"} -w '\n%{http_code}'); echo "HTTP $(tail -n1 <<<"$out")  $(head -n -1 <<<"$out" | cut -c1-400)"; RESP=$(head -n -1 <<<"$out"); }

# ---------- Venda 1: 3 itens, desconto, dinheiro parcial + crediário 3x, finalizar 2x
passo "aberta (sem venda)";              req POST /venda/aberta "{\"N_ControleCaixa\":$CS}"
passo "nova";                            req POST /venda/nova "{\"n_controlecaixa\":$CS}"; V1=$(j n_codigocupom <<<"$RESP")
B="\"n_controlecaixa\":$CS,\"n_codigocupom\":$V1"
passo "nova de novo (409)";              req POST /venda/nova "{\"n_controlecaixa\":$CS}"
passo "item 1001 x2";                    req POST /venda/item/add "{$B,\"n_codigoproduto\":1001,\"quantidade\":2}"
passo "item 1002";                       req POST /venda/item/add "{$B,\"n_codigoproduto\":1002}"
passo "item 1006";                       req POST /venda/item/add "{$B,\"n_codigoproduto\":1006}"
passo "desconto 10%";                    req PUT /venda/desconto "{$B,\"tipo_operacao\":\"DESCONTO\",\"tipo_desconto\":\"%\",\"n_desc_acre_porc_geral\":10}"
passo "cliente 1-0001";                  req POST /venda/cliente/atualizar "{$B,\"codigo_cliente\":\"1-0001\"}"
passo "aberta";                          req POST /venda/aberta "{\"N_ControleCaixa\":$CS}"; TOTAL=$(j totais.totais.total_liquido <<<"$RESP")
passo "dinheiro 10,00";                  req POST /venda/formapagto/add "{\"base\":{\"N_ControleCaixa\":$CS,\"N_CodigoCupom\":$V1,\"N_Cod_FormaPagto\":1,\"Valor\":10}}"
RESTO=$(node -e "console.log((Math.round($TOTAL*100)-1000)/100)")
passo "crediário $RESTO em 3x";          req POST /venda/formapagto/add "{\"base\":{\"N_ControleCaixa\":$CS,\"N_CodigoCupom\":$V1,\"N_Cod_FormaPagto\":9,\"Valor\":$RESTO},\"parcelamento\":{\"FoiInformado\":true,\"Parcelas\":3,\"PrazoDias\":30,\"ManterMesmoDiaMes\":true}}"
passo "listar pagamentos";               req GET "/venda/formapagto?n_controlecaixa=$CS&n_codigocupom=$V1"
passo "finalizar";                       req POST /venda/finalizar "{$B}"
passo "finalizar de novo (idempotente)"; req POST /venda/finalizar "{$B}"
passo "aberta (sem venda de novo)";      req POST /venda/aberta "{\"N_ControleCaixa\":$CS}"

# ---------- Venda 2: TEF repetido com o mesmo NSU, cancelar TEF, estornar a venda
passo "nova 2";                          req POST /venda/nova "{\"n_controlecaixa\":$CS}"; V2=$(j n_codigocupom <<<"$RESP")
B2="\"n_controlecaixa\":$CS,\"n_codigocupom\":$V2"
passo "item 1001";                       req POST /venda/item/add "{$B2,\"n_codigoproduto\":1001}"; T2=$(j totais.totais.total_liquido <<<"$RESP")
NSU=${NSU:-$(date +%s)}
TEF="\"N_ControleCaixa\":$CS,\"N_CodigoCupom\":$V2,\"CodigoLoja\":1,\"origem_venda\":\"PDV\",\"valor\":$T2,\"tef_nsu\":\"000$NSU\",\"tef_cod_autorizacao\":\"AUT01\",\"tef_bandeira\":\"VISA\",\"tef_tipo_transacao\":\"CREDITO_AVISTA\",\"tef_qtd_parcelas\":1"
passo "ativar-pinpad";                   req POST /venda/tef/ativar-pinpad "{\"codigo_terminal\":250,\"CodigoLoja\":1}"
passo "finalizar-transacao NSU $NSU";    req POST /venda/tef/finalizar-transacao "{$TEF,\"tef_payload\":{\"isApproved\":true,\"charge\":{\"nsu\":\"$NSU\",\"acquirerName\":\"ADITUM\",\"cardholderReceipt\":[\"VIA CLIENTE\"]}}}"
passo "finalizar-transacao repetido";    req POST /venda/tef/finalizar-transacao "{$TEF,\"tef_payload\":{\"isApproved\":true,\"charge\":{\"nsu\":\"$NSU\"}}}"
passo "listar (1 pagamento só)";         req GET "/venda/formapagto?n_controlecaixa=$CS&n_codigocupom=$V2"
passo "reimprimir";                      req POST /venda/tef/reimprimir-comprovante "{\"tef_nsu\":\"$NSU\",\"tef_payload\":{}}"
passo "estornar com TEF aprovado (409)"; req POST /venda/estornar "{$B2,\"n_codigooperador\":1,\"n_codigooperador_liberacao\":1,\"motivo_cancelamento\":\"Cliente desistiu da compra\"}"
passo "cancelar-transacao";              req POST /venda/tef/cancelar-transacao "{$TEF,\"tef_payload\":{\"canceled\":true}}"
passo "evento CANCELAMENTO";             req POST /tef/eventos "{\"tipo_evento\":\"CANCELAMENTO\",\"sucesso\":true,\"tef_nsu\":\"$NSU\",\"mensagem\":\"cancelada no PDV\"}"
passo "estornar venda 2";                req POST /venda/estornar "{$B2,\"n_codigooperador\":1,\"n_codigooperador_liberacao\":1,\"motivo_cancelamento\":\"Cliente desistiu da compra\"}"
passo "finalizar venda cancelada (409)"; req POST /venda/finalizar "{$B2}"
```

## Pendências

- O front ainda não chama `/venda/finalizar` nem `/tef/eventos` (são rotas novas).
- `customer.code` do `VendaParaFiscal`: o ideal é o shared passar a `string` (código do cliente). Até lá, valem o id
  interno e `codeText`.
- Ajustar no shared o comentário de `vendaFinalizarErro` que fala em 409 para venda já fechada.
