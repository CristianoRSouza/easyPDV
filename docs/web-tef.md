# Web: módulo TEF (`apps/web/src/modules/tef`)

Dono: WEB-3. Leia junto com `web-integracao.md`, `decisoes.md` item 7, `inventario/tef-local.md` e `inventario/telas.md` §3.5.

## Estrutura

```
modules/tef/
├── index.ts                              API pública do módulo
├── api/
│   ├── agente-tef.ts                     agente local https://localhost:4090/v2 (direto do navegador)
│   └── tef-api.ts                        backend: /venda/tef/* e POST /tef/eventos (via apiClient/BFF)
├── lib/                                  funções puras
│   ├── mensagens.ts                      tradução dos status do pinpad, texto dos erros, "já cancelada" (-1950)
│   ├── nsu.ts                            normalização do NSU (dígitos, 9 dígitos, merchantChargeId)
│   ├── opcoes.ts                         opções 1–4 → corpo da autorização e vocabulário tef_tipo_transacao
│   ├── valor.ts                          valor em centavos (teclado)
│   ├── retentativa.ts                    comRetentativa (finalizar/cancelar/eventos)
│   ├── registro-pendente.ts              aprovações ainda não registradas (localStorage)
│   └── fila-eventos.ts                   eventos de auditoria que não chegaram ao backend (localStorage)
├── hooks/
│   ├── use-pinpad-tef.ts                 ativar → status → init; carga de tabelas; desativação; painel de status
│   ├── use-cobranca-tef.ts               máquina de estados do Cartão TEF
│   ├── use-cancelamento-tef.ts           Cancelar TEF (checkout)
│   ├── use-tef-pendentes.ts              listar / confirmar / desfazer / reimprimir pendentes
│   ├── use-tef-reimpressao-cancelamento.ts  reimpressão e cancelamento por NSU (administrativo)
│   ├── use-tef-admin.ts                  orquestra o administrativo
│   ├── use-eventos-tef.ts                POST /tef/eventos com fila local
│   ├── use-contexto-tef.ts               terminal (da sessão) e loja
│   ├── use-trava-operacao.ts             uma operação por vez (trava síncrona)
│   ├── use-acao-menu-tef-admin.tsx       item "Administrativo TEF" do menu + diálogo
│   └── use-registros-tef-pendentes.ts    aprovações não registradas da venda (para o checkout)
└── components/
    ├── CartaoTEFDialog.tsx  (+ cartao/: StepperTEF, ResumoValoresTEF, StepValorTEF, StepOpcaoTEF, StepParcelasTEF, PendenteRegistroPanel)
    ├── CancelarTEFDialog.tsx
    ├── TEFAdminDialog.tsx   (+ admin/TEFAdminMenu)
    └── TEFStatusPanel, TEFDialogHeader, NsuKeypadStep, PendentesTable, ComprovanteViewerDialog, ConfirmarAcaoPendenteAlert
```

## Como os outros módulos usam

| O quê | Quem usa | Como |
|---|---|---|
| `CartaoTEFDialog` | checkout (WEB-2), forma 602 | `{ open, onOpenChange, valorRestante, valorTotalVenda, permitirTroco?, onPagamentoRegistrado }`. Autocontido: lê a venda de `useVenda()`. Em `onPagamentoRegistrado`, recarregue os pagamentos (`GET /venda/formapagto`). O diálogo já fecha sozinho. |
| `CancelarTEFDialog` | checkout, excluir pagamento TEF | `{ open, onOpenChange, transacao, n_controlecaixa, n_codigocupom, onCancelado }`. Em `onCancelado`, quem chama só recarrega os pagamentos: a API já tirou o pagamento da venda ao gravar o cancelamento (decisoes.md item 7). |
| `useAcaoMenuTefAdmin(habilitada = true)` | `FrenteDeCaixa` (WEB-1) | `const tefAdmin = useAcaoMenuTefAdmin();` e renderizar `{tefAdmin}` na árvore. Registra "Administrativo TEF" no menu lateral (precisa do `AcoesMenuProvider`, que já está no layout) e devolve o elemento do diálogo. |
| `useRegistrosTefPendentes(venda)` | checkout, antes de `POST /venda/finalizar` | Lista as aprovações no cartão ainda não gravadas na venda. Enquanto não estiver vazia, **não feche a venda**: reabra o `CartaoTEFDialog`, que mostra a pendência primeiro. |

Tudo é exportado por `@/modules/tef` (`index.ts`) e também pelos caminhos dos arquivos do contrato.

## Fluxos

### Conexão com o pinpad (`usePinpadTEF`, os 3 diálogos)
1. `POST /venda/tef/ativar-pinpad { codigo_terminal, CodigoLoja }`. O terminal vem da **sessão**, ou do cookie da máquina se a sessão não trouxer; o legado usava o `caixaData` do localStorage. A loja vem de `/loja/pdv`.
2. `GET /v2/status`: se está inicializado e tem `terminalInfo`, está pronto.
3. Senão, `POST /v2/pinpad/init` com o `pinpad_body` (validado pelo `pinpadBody` do shared).

O `aditum_token` fica só em memória: não vai para storage nem para log, e é descartado ao fechar o diálogo. Em erro, o painel mostra "Reconectar".

### Cobrança (`CartaoTEFDialog` / `useCobrancaTEF`)

Estados: `valor → opcao → (parcelas) → processando → registrando → concluido`. Há três desvios:
- `pendentes`: o agente tem transações não confirmadas;
- `pendente-registro`: aprovado no cartão, mas não gravado;
- `desfazendo`: estornando no agente.

1. **Antes da 1ª cobrança**, com o pinpad conectado, roda `GET /v2/charge/pending`. Se houver pendentes, a cobrança fica bloqueada: a lista aparece com Confirmar e Desfazer, cada um com um alerta de confirmação. Cada ação vira um evento `origem: CHECKOUT`. Com a lista vazia, a cobrança é liberada. Se a consulta falhar, a cobrança é liberada com o erro no painel.
2. Se esta venda tem uma **aprovação não registrada** no localStorage (diálogo fechado no meio, página recarregada), o diálogo abre direto em `pendente-registro`.
3. `POST /v2/charge/authorization` com polling a cada 1 s, até 120 vezes. Os status são traduzidos no painel. O polling para quando chegam `errors`, `charge != null` ou `FINISHED`; o legado parava em `charge !== null`. Até 3 falhas de rede seguidas são toleradas.
4. **Aprovado** (`success` + `isApproved` + NSU):
   1. o NSU e o corpo completo do `finalizar-transacao` (com o `tef_payload` = a resposta inteira do agente) são gravados no localStorage **antes de qualquer outra chamada**;
   2. `GET /v2/charge/confirmation/{nsu}`, até 2 tentativas, como o legado;
   3. `POST /venda/tef/finalizar-transacao`, até 3 tentativas (0,8 s e 2 s). A rota é idempotente por NSU, então repetir não duplica.
5. Sucesso: remove o registro local, avisa com toast, chama `onPagamentoRegistrado()` e fecha.
6. Recusa: mostra a mensagem e continua no mesmo passo para tentar de novo. Se não houve resposta final (`TIMEOUT`, `COMUNICACAO_PERDIDA`, `APROVADA_SEM_NSU`), consulta as pendentes na hora, porque pode ter sobrado uma aprovação pendurada.

### Pendente de registro (`PendenteRegistroPanel`)

Mostra valor, NSU, autorização e motivo, com três ações:
- **Tentar registrar de novo:** confirma no agente, se ainda não estava confirmado, e repete o `finalizar-transacao` com o mesmo corpo.
- **Desfazer no cartão:**
  - confirmada → `GET /v2/charge/cancelation/by-id/{nsu}` (polling, pode pedir o cartão);
  - não confirmada → `GET /v2/charge/reversal/by-nsu/{nsu}`.

  Em ambos os casos registra `POST /tef/eventos` (`CANCELAMENTO` ou `DESFAZIMENTO`, `origem: CHECKOUT`, com o payload da autorização e da resposta), remove o registro local e volta ao início.
- **Resolver depois:** fecha com aviso. O registro continua no localStorage e volta na próxima abertura; o checkout vê pelo `useRegistrosTefPendentes`.

Esc, clique fora e o X ficam desativados nesse estado e durante `processando`, `registrando` e `desfazendo`.

### Cancelamento no checkout (`CancelarTEFDialog`)

1. `GET /v2/charge/cancelation/by-id/{nsu}`, com NSU sem padding, como o legado.
2. Sucesso: `canceled`, `charge.isCanceled` ou erro `-1950`/"JÁ CANCELADA".
3. `POST /venda/tef/cancelar-transacao` (3 tentativas). O `tef_tipo_transacao` vem do `DescricaoDCP`: `DEBITO`, `CREDITO_PARCELADO_LOJA_{n}X` etc.
4. Grava → `onCancelado()`.

Se o backend não gravar, o diálogo vai para o estado "cancelado no cartão, sem registro", com duas saídas:
- **Tentar gravar de novo**;
- **Prosseguir:** registra o evento `CANCELAMENTO`/`CHECKOUT` e chama `onCancelado()`. O estorno no cartão já aconteceu; o evento tira o pagamento da venda na API (se ele ficar na fila local, o pagamento continua até o evento chegar).

O legado seguia calado.

### Administrativo TEF (`TEFAdminDialog`)

Menu operado por setas + Enter, Esc volta ao menu:
- **Reimpressão:** NSU (teclado físico ou toque) → `GET /v2/charge/by-nsu/{nsu9}` → `POST /venda/tef/reimprimir-comprovante`, que exige `success` e `reimpressao_ok` → evento `REIMPRESSAO`.
- **Cancelamento:** `GET /v2/charge/cancelation/by-id/{nsu9}` (polling) → evento `CANCELAMENTO`, inclusive em falha, com `sucesso:false` → reimprime o comprovante. Se a reimpressão falhar, avisa, mas o cancelamento vale.
- **Carga de tabelas:** ativar + `init` forçado → evento `CARGA_TABELAS`.
- **Desativação:** `GET /v2/pinpad/deactivation` → evento `DESATIVACAO`.
- **Pendentes:** página 1, 5 itens, com quatro ações:
  - Confirmar e Desfazer, cada uma com alerta → eventos `CONFIRMACAO` e `DESFAZIMENTO`;
  - Ver comprovante (via loja ou via cliente);
  - Reimprimir → evento `REIMPRESSAO`.

  O NSU é `nsu` ou os 9 últimos dígitos de `merchantChargeId`.

Os eventos levam `codigo_terminal` e `CodigoLoja` e, no checkout, `N_ControleCaixa` e `N_CodigoCupom`. Se o `POST /tef/eventos` falhar duas vezes, o evento vai para a fila `pdv_tef_eventos_pendentes` no localStorage. A fila é reenviada no próximo evento bem-sucedido e ao abrir o administrativo.

## Garantias de dinheiro (decisoes.md item 7)

| Risco | Garantia |
|---|---|
| Cartão cobrado sem pagamento na venda (no legado, a falha do `finalizar` virava só um toast) | NSU e corpo persistidos **antes** do registro; retentativas idempotentes; estado `pendente-registro` que não fecha como sucesso; desfazer com evento; restauração na próxima abertura; `useRegistrosTefPendentes` para o checkout não fechar a venda. |
| Pagamento gravado para transação não confirmada (o adquirente pode desfazê-la) | Só grava no backend o que foi **confirmado** no agente. Confirmação falhou → `pendente-registro`, e o desfazer usa o reversal. |
| Cobrança em dobro por duplo clique ou Enter repetido | `useTravaOperacao`: trava síncrona por `ref`, antes do próximo render; botões desativados; Enter ignorado fora dos passos. |
| Cobrar de novo com uma aprovação pendurada no pinpad | Pendentes do agente consultadas antes da 1ª cobrança e depois de toda falha sem resposta final. |
| Pagamento duplicado por repetir o `finalizar` | Idempotência por `(terminal, NSU)` no backend; o web repete sempre o mesmo corpo. |
| Operação do administrativo sem auditoria | Todo cancelamento, confirmação, desfazimento, reimpressão, carga e desativação vai para `POST /tef/eventos`, com fila local se o backend estiver fora. |
| Agente pendurado | Timeout em toda chamada: 30 s, e 120 s no `init`. Polling limitado a 120 × 1 s. |

**Mudança consciente em relação ao legado:** o legado confirmava no agente e gravava no backend sem checar o resultado da confirmação. A V2 mantém a ordem (aprovar → confirmar → gravar), mas **não grava** se a confirmação falhar.

## Testes

Rode `npx vitest run src/modules/tef` (54 testes). O `fetch` é mockado: o agente e o BFF são simulados juntos em `test-utils.tsx`, sem esperas reais.
- `lib/tef-lib.test.ts`: mensagens, NSU, opções, valor, retentativa, registro pendente.
- `api/agente-tef.test.ts`: token cru, timeout, rede, validação, polling (status, parada, perda de comunicação, limite), NSU por rota, -1950, pendentes, desativação.
- `hooks/use-pinpad-tef.test.tsx`: terminal da sessão, status pula o init, init, erro e reconexão, agente fora, carga de tabelas.
- `components/CartaoTEFDialog.test.tsx`:
  - aprovada e registrada;
  - parcelado;
  - troco;
  - registro falha → tentar de novo;
  - registro falha → desfazer, com evento;
  - confirmação falha → não registra, reversal;
  - duplo clique;
  - recusa;
  - pendentes (desfazer/confirmar, com evento);
  - restauração;
  - perda de comunicação.
- `components/CancelarTEFDialog.test.tsx`, `components/TEFAdminDialog.test.tsx`, `hooks/use-acao-menu-tef-admin.test.tsx`.

## Como testar com o agente real

1. Instale e inicie o agente TEF da Aditum na máquina do caixa (porta 4090) com o pinpad conectado.
2. Abra `https://localhost:4090/v2/status` no **mesmo navegador** do PDV e aceite o certificado autoassinado. Sem isso, o `fetch` falha e o painel mostra "Não foi possível comunicar com o agente TEF".
3. O CSP do `next.config.ts` já libera `connect-src https://localhost:4090`. O agente precisa responder ao CORS da origem do PDV (`http://localhost:3000` em dev).
4. Configure na API o TEF do terminal: `ativar-pinpad` tem de devolver `aditum_token` e um `pinpad_body` válido.
5. Suba a API e o web (`npm run dev:api` e `npm run dev` em `apps/web`), faça login com o terminal configurado e abra o caixa.
6. Roteiro:
   1. Administrativo TEF → "Carga de Tabelas". O painel deve mostrar "Tabelas carregadas!".
   2. Venda → checkout → Cartão TEF → débito de valor baixo. Confira o pagamento na venda e a linha em `pdv.tef_transactions`.
   3. **Falha de registro:** pare a API logo depois de passar o cartão. O diálogo fica em "Aprovado no cartão, pendente de registro". Suba a API e use "Tentar registrar de novo"; deve surgir um pagamento só. Repita e use "Desfazer no cartão"; confira o evento em `/tef/eventos`.
   4. **Pendentes:** interrompa o agente durante uma cobrança (feche o processo após aprovar). Ao reabrir o Cartão TEF, a lista de pendentes aparece antes da cobrança.
   5. Excluir o pagamento TEF no checkout → Cancelar TEF → confira o `cancelar-transacao`.
   6. Administrativo → Reimpressão e Cancelamento por NSU, Pendentes e Desativação. Confira cada evento no backend.
