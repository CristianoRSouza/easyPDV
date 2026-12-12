# Agente TEF local — `https://localhost:4090/v2/*`

> **Serviço externo de dispositivo, chamado DIRETO pelo navegador** (não passa pelo backend `/api`).
> É o agente da Aditum instalado na máquina do caixa, que fala com o pinpad. A V2 **não implementa** estas rotas;
> o front Next.js continua chamando o agente. A API Nest só fornece credenciais (`/venda/tef/ativar-pinpad`) e
> persiste os resultados (`/venda/tef/finalizar-transacao`, `/venda/tef/cancelar-transacao`, `/venda/tef/reimprimir-comprovante`).
>
> Fonte: `easyPDVvelho/src/services/delphiApi.ts:1490-2364` e os diálogos `CartaoTEFDialog.tsx`, `CancelarTEFDialog.tsx`, `TEFAdminDialog.tsx`.
> Contratos de resposta foram lidos da tipagem e do uso no front; o comportamento do agente é (inferido).

## 0. Regras gerais
- **Auth**: header `Authorization: <aditum_token>` **cru (sem "Bearer")**, obtido de `POST /api/venda/tef/ativar-pinpad`
  (`aditum_token`). O token não é persistido: cada diálogo chama `ativar-pinpad` ao abrir.
- **HTTPS em localhost**: o navegador precisa confiar no certificado do agente (mixed content / cert self-signed) (inferido).
- **Polling**: autorização, cancelamento e reversal são feitos **repetindo a mesma requisição a cada 1 s, até 120 vezes**
  (2 min). O agente devolve `status` intermediário (`STARTING_TRANSACTION`, `CHECK_CARD_EVENT`, `GETTING_PIN`, `PROCESSING_ONLINE`,
  `FINISHED`, ...) traduzido por `traduzirMensagemTEF` (`delphiApi.ts:132-180`, tabela de ~40 status → PT-BR).
- **NSU**: alguns pontos aplicam `padStart(9,'0')` (busca por NSU e cancelamento administrativo), outros não (cancelamento
  a partir do Checkout, confirmação, reversal). Inconsistência do legado.
- **Erro `code: -1950`** ou texto contendo "JÁ CANCELADA" = transação já cancelada → tratado como **sucesso**.
- **Estado local**: `setTEFAtivo(true)` após status/init OK; `setTEFAtivo(false)` após desativação; `tefAtivo` volta a `"false"` ao abrir o
  caixa (`useCaixaStatus.ts:44`). `getTEFAtivo` nunca é lido.

## 1. `GET /v2/status`
- `delphiApi.verificarStatusTEF(authToken)` (`delphiApi.ts:1491-1534`) ← `CartaoTEFDialog.tsx:118`, `CancelarTEFDialog.tsx:96`, `TEFAdminDialog.tsx:140`.
- Resposta do agente (lida): `{ status: "Initialized"|"Ok"|..., paymentInProgress?: boolean, terminalInfo?: { contactlessSupported, manufacturer, model, serialNumber }, errors?: [{errorCode, message}] }`.
- O wrapper devolve `{ success: !errors.length, isInitialized: status in ("Initialized","Ok"), status, paymentInProgress, terminalInfo, errors }`.
- Regra: `success && isInitialized && terminalInfo` → pula o init.

## 2. `POST /v2/pinpad/init`
- `delphiApi.inicializarPinpad(authToken, pinpadData)` (`delphiApi.ts:1537-1604`) ← `CartaoTEFDialog.tsx:145`, `CancelarTEFDialog.tsx:124`,
  `TEFAdminDialog.tsx:167` e `:280` (carga de tabelas, forçado sem checar status).
- Body = `JSON.parse(pinpad_body)` vindo do backend:
  `{ applicationName, applicationVersion, cnpj, activationCode, contactless: boolean, pinpadMessages: { approvedMessage, declinedMessage, initializationMessage, processingMessage } }`.
- Resposta: `{ success, availableBrands?: string[], errors?: string[] | [{description|message}], hostInfo?: { applicationName, applicationVersion, kernelType, kernelVersion, machineUniqueId, osType, osVersion }, merchantInfo?: { acquirers[], fantasyName, id, isActive, merchantDocument }, terminalInfo?: { contactlessSupported, manufacturer, manufacturerVersion, model, osVersion, serialNumber, specVersion }, traceKey?: string|null }`.
- LIDO: `success`, `terminalInfo.model`, `merchantInfo.fantasyName`, `errors`.

## 3. `POST /v2/charge/authorization` (pagamento, com polling)
- `delphiApi.processarPagamentoTEF(authToken, dados, onStatusUpdate)` (`delphiApi.ts:1607-1703`) ← `CartaoTEFDialog.tsx:318`.
- Body: `{ amount: <centavos inteiros>, paymentType: "Debit"|"Credit"|null, installmentType: "None"|"Merchant"|"Issuer", installmentNumber: number }`.
  Mapeamento da opção da UI (`CartaoTEFDialog.tsx:294-311`):
  | Opção UI | paymentType | installmentType | installmentNumber |
  |---|---|---|---|
  | 1 Débito | Debit | None | 1 |
  | 2 Crédito à vista | Credit | None | 1 |
  | 3 Parcelado loja | Credit | Merchant | n |
  | 4 Parcelado ADM (emissor) | Credit | Issuer | n |
- A mesma requisição é reenviada a cada 1 s (até 120). Para quando: `errors.length > 0` **ou** `charge !== null` (atenção: `undefined !== null` →
  para na 1ª resposta se o agente omitir `charge`) **ou** `status === "FINISHED"`. Timeout → `{success:false, errors:[{errorCode:"TIMEOUT"}]}`.
- Resposta: `{ success, isApproved?, status?, charge?: { acquirerName, aid, amount, authorizationCode, authorizationResponseCode, brand, cardNumber, creationDateTime, installmentNumber, installmentType, isApproved, isCanceled, isCaptured, nsu, paymentType, transactionId, cardholderReceipt?: string[], merchantReceipt?: string[] }, errors?: [{errorCode, message}] }`.
- Se `success && isApproved && charge.nsu` → chama automaticamente `GET /v2/charge/confirmation/{nsu}` (§4) e, em seguida, o front chama
  `POST /api/venda/tef/finalizar-transacao` com `tef_payload` = **este objeto inteiro**.

## 4. `GET /v2/charge/confirmation/{nsu}`
- Automática após aprovação: `confirmarPagamentoTEF` (`delphiApi.ts:1706-1725`) — resposta `{ confirmed, success }`, ignorada.
- Pendentes no administrativo: `confirmarTransacaoPendente` (`delphiApi.ts:2247-2285`) ← `TEFAdminDialog.tsx:397`. Sucesso = `response.ok`; erro lê `errors`.
- NSU sem padding.

## 5. `GET /v2/charge/cancelation/by-id/{nsu}` (cancelamento, com polling)
- A partir do Checkout (excluir pagamento TEF): `cancelarTransacaoTEF` (`delphiApi.ts:1808-1923`) ← `CancelarTEFDialog.tsx:189`. NSU **sem** padding.
  Para em `status==="FINISHED"` (sucesso ⇔ `canceled===true`), em `errors` sem FINISHED (falha), ou quando `charge.isCanceled` vem definido.
  Depois o front chama `POST /api/venda/tef/cancelar-transacao` e então `POST /api/venda/formapagto/delete`.
- Administrativo: `cancelarTransacaoPorNSU` (`delphiApi.ts:2004-2129`) ← `TEFAdminDialog.tsx:622`. NSU **com** `padStart(9,'0')`.
  Sucesso se `canceled===true`, erro `-1950`, ou `charge.isCanceled`. Depois só reimprime (`/api/venda/tef/reimprimir-comprovante`) — **não grava o cancelamento no backend**.
- Resposta: `{ status, canceled: boolean, charge?: { acquirerName, acquirerNsu, aid, amount, authorizationCode, authorizationResponseCode, brand, cancelationDateTime, captureDateTime, cardHolderName, cardNumber, cardholderReceipt[], creationDateTime, installmentNumber, installmentType, isApproved, isCanceled, isCaptured, merchantChargeId, merchantReceipt[], merchantTransactionId, metadata, nsu, origin, paymentType, transactionId }, errors?: [{errorCode, code?, description, message}] }`.

## 6. `GET /v2/charge/by-nsu/{nsu9}`
- `buscarTransacaoPorNSU` (`delphiApi.ts:1926-2001`) ← `TEFAdminDialog.tsx:514` (reimpressão por NSU). NSU com padding de 9.
- Resposta = **a transação crua** (sem envelope). Sucesso ⇔ `result.nsu` existe. Erro lê `errors[0].description|message` ou `operatorMessage`.

## 7. `GET /v2/charge/pending?currentPage=1&pageSize=5`
- `buscarTransacoesPendentes` (`delphiApi.ts:2193-2244`) ← `TEFAdminDialog.tsx:356`. Sempre página 1, 5 itens (sem paginação na UI).
- Resposta: `{ success, charges: [{ acquirerName, aid, amount, authorizationCode, brand, cancelationDateTime, captureDateTime, cardNumber, creationDateTime, installmentNumber, installmentType, isApproved, isCanceled, isCaptured, merchantChargeId, nsu, paymentType, transactionId, merchantReceipt?, cardholderReceipt? }], errors }`.
- Para cada pendente a UI oferece: confirmar (§4), desfazer (§8), ver comprovante (`merchantReceipt` ou `cardholderReceipt`), reimprimir via backend.
  NSU usado: `nsu || merchantChargeId.slice(-9)`.

## 8. `GET /v2/charge/reversal/by-nsu/{nsu}` (desfazimento, com polling)
- `desfazerTransacaoPendente` (`delphiApi.ts:2288-2364`) ← `TEFAdminDialog.tsx:437`. NSU sem padding.
- Sucesso: `canceled===true` ou `status==="FINISHED"` ou erro `-1950`/"JÁ CANCELADA". Resposta como §5.

## 9. `GET /v2/pinpad/deactivation`
- `desativarPinpad` (`delphiApi.ts:2149-2190`) ← `TEFAdminDialog.tsx:315`. Sucesso = `response.ok` (corpo `null`). Depois `setTEFAtivo(false)`.

## 10. Sequências
**Pagamento TEF (CartaoTEFDialog)**
1. `POST /api/venda/tef/ativar-pinpad` → `aditum_token`, `pinpad_body`, `titulo_solucao_tef`
2. `GET /v2/status` → se não inicializado: `POST /v2/pinpad/init`
3. operador digita valor (centavos) e opção 1-4 (+ parcelas para 3/4); troco bloqueado se `permitir_troco="N"`
4. `POST /v2/charge/authorization` (polling) → aprovado
5. `GET /v2/charge/confirmation/{nsu}` (automático)
6. `POST /api/venda/tef/finalizar-transacao` (cria o pagamento; falha só gera toast — **cartão cobrado sem pagamento gravado**)
7. Checkout recarrega `GET /api/venda/formapagto`

**Cancelar pagamento TEF (excluir no Checkout)**
ativar-pinpad → status/init → `GET /v2/charge/cancelation/by-id/{nsu}` (polling) → `POST /api/venda/tef/cancelar-transacao` (falha tolerada) → `POST /api/venda/formapagto/delete`.

**Administrativo TEF (menu lateral)**: reimpressão por NSU, cancelamento por NSU, carga de tabelas (init forçado), desativação, pendentes
(confirmar/desfazer/comprovante/reimprimir). Só a reimpressão toca o backend.

## 11. Pontos para a V2
- Idempotência de `finalizar-transacao` por NSU e rotina de reconciliação (transações aprovadas no agente sem pagamento na venda).
- Gravar no backend cancelamentos/confirmações/reversals feitos pelo administrativo (hoje se perdem).
- Unificar vocabulário de `tef_tipo_transacao` (finalizar vs. cancelar) e a regra de padding do NSU.
- Corrigir a condição de parada `charge !== null` no polling.
- Centralizar o fluxo "ativar → status → init" num hook único (`usePinpadTEF`) — hoje copiado em 3 diálogos.
