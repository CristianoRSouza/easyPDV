# API — módulos do API-1 (onda B)

Módulos `auth`, `liberacao`, `loja`, `caixa`, `catalogo`, `cliente` e `hardware` em `apps/api/src/modules/`.
Contratos: `@easypdv/shared` (nenhum contrato foi editado). Convenções: `api-convencoes.md`.

## Rotas implementadas (todas sob `/api`)

| Rota | Módulo | Família | Observação |
|---|---|---|---|
| GET `/auth/usuario/:codigo` | auth | A | Pública. 400 vazio, 404 inexistente/não numérico, 403 inativo. Foto em base64 ou `""`. |
| POST `/auth/login` | auth | A | Pública. Senha errada = **200** `{success:false, erro:"Senha inválida"}`. 404 inexistente, 403 inativo. `codigo_terminal` opcional (senão `DEFAULT_TERMINAL_ID`); terminal inexistente 404, inativo 403. Grava `last_access_at`. |
| POST `/operador/ultimoacesso` | liberacao | C | Operador da sessão. `entrada_sistema:true` registra o acesso e não pede senha. |
| POST `/operador/pedirsenha` | liberacao | C | Lista operadores ativos com rank ≥ o exigido. 404 operação inexistente; 409 se ninguém pode liberar. |
| POST `/operador/validarsenha` | liberacao | C | Recusa = 200 `data.autorizado:false` + `data.mensagem`. Autorizado = linha em `release_authorizations` e `data.id_liberacao`. |
| GET `/loja/pdv` | loja | A | Loja do terminal da sessão (cai na `is_local`). CNPJ formatado; `codigocidade`, `cidade`, `estado`, `cep`. |
| GET `/caixa/status` | caixa | A | Aberto = sessão `open` de **hoje** (America/Sao_Paulo). Terminal inexistente 404 com `aberto:false`. |
| GET `/caixa/abertura` | caixa | A | `dataHoraServidor` `DD/MM/AAAA HH:MM:SS`; próximo `n_controlecaixa` lido da sequência sem consumi-la; `saldoAnterior` = `closing_amount` do último caixa fechado do terminal. |
| POST `/caixa/abertura` | caixa | A | Ver "Regras". `dataAbertura` `AAAA-MM-DD`, `horaAbertura` `HH:MM:SS`. 409 se já há caixa hoje. |
| GET `/produtos/pdv` | catalogo | D | De `pdv.catalog_products` (lê `public`): ativos e não escondidos (`pdv.product_pos_settings`), por descrição. `foto` `""` + `fotoUrl` opcional. Erro 500 `{success:false, error}`. |
| GET `/comandas/pdv` | catalogo | D | Comandas `open` da loja; `valorTotal` = soma dos itens `open`; `tempoAberto` = minutos desde o 1º item em aberto. Erro 500 `[]`. |
| POST `/formapagto/pdv` | catalogo | D | Corpo `{0,0}` validado e ignorado: terminal e operador vêm da sessão. -1/-2 saem negativos. |
| POST `/preferencias/formapagto` | catalogo | C | Aceita 601/602 ou -1/-2, grava -1/-2. Escopo: terminal da sessão, `operator_id` nulo. 404 forma inexistente. |
| POST `/preferencias/formapagto/restaurar-padrao` | catalogo | C | Apaga as preferências do terminal (gerais e do operador da sessão). |
| GET `/nfce/formapagto` | catalogo | C | tPag ativos (`"01"`…). |
| GET `/bancos` | catalogo | D | Bancos ativos. |
| GET `/contas_bancarias` | catalogo | B | Contas ativas da loja do terminal. |
| GET `/adquirentecartao` | catalogo | D | Padrão primeiro. |
| GET `/operadoracartao?str_id=` | catalogo | D | Bandeiras ativas do adquirente; código string. |
| GET `/planocartao?n_codigoopcartao=&str_id=` | catalogo | D | Tudo string; bandeira não numérica = `[]`. |
| GET `/cbs/uf` | catalogo | C | |
| GET `/cidade?uf=` | catalogo | C | UF em maiúsculas; nomes iguais aos de `/loja/pdv` e `/cliente/documento` (vêm todos de `pdv.cities`). |
| GET `/motoboy/lista` | catalogo | A | Só ativos. |
| GET `/cliente/documento?doc=&tipo=` | cliente | B | Não encontrado = 200 `data: {}`. Endereço padrão (ou o primeiro). |
| GET `/cliente/telefone?telefone=` | cliente | A | Um item por (cliente, endereço). Não encontrado = 404 `{success:false, erro}`. |
| POST `/cliente/consultar` | cliente | B | Filtros combinados com AND; erro com `error`. Limite de 200 linhas. |
| GET `/cliente/contasbancarias?codigo_cliente=` | cliente | D | Contas de cheque não excluídas; `[]` se nada. |
| POST `/cliente/contabancaria/delete` | cliente | C | Exclusão lógica (`deleted_at`). 404 se não existe ou já excluída. |
| GET `/balanca/peso` | hardware | A | Porta `BALANCA` (adaptador simulado, `SIMULATED_SCALE_WEIGHT`), exportada pelo `HardwareModule`. |

## Regras

- **Erros no envelope da família.** `catalogo/http/familia.ts` tem `validarNaFamilia` (o 400 sai no formato da rota),
  `erroNaFamilia` e `naFamilia` (erro inesperado vira 500 no formato da rota, sem vazar a mensagem interna). Os
  outros módulos do API-1 importam de lá. Candidato a ir para `common/` se os outros donos quiserem.
- **Token.** Claims com códigos: `sub` = operador, `tm` = terminal, `st` = loja (ver `api-convencoes.md`).
- **Caixa.** Numa transação: trava a linha do terminal (`for update`), confere operador ativo, olha a sessão `open`:
  de hoje → 409; de dia anterior → `expired` + `closed_at` (log de aviso). Grava a sessão e o movimento
  `opening_float`. O índice único parcial é a rede de segurança (23505 → 409).
- **Liberação.**
  - Terminal = sempre o da sessão (o front legado manda 7 fixo).
  - Operação sem `codigo_operacao` (front legado): se o operador digitado é o próprio da sessão, é a confirmação do
    `/ultimoacesso` (atualiza `last_access_at`, não grava liberação, sem `id_liberacao`); senão vale a 26.
  - Ordem de checagem do autorizador: existe → ativo → senha (`crypt`) → rank do nível ≥ rank exigido.
  - Dupla liberação: a etapa 1 grava `stage 1`; a etapa 2 exige outro operador e grava `stage 2` ligado à etapa 1.
    A etapa 1 vem do `id_liberacao` enviado ou, no front legado (que não o manda), da etapa 1 pendente mais recente
    (até 10 min) do mesmo terminal, operação e solicitante. Quem tem `skip_double_release` libera sozinho.
  - `n_controlecaixa`/`n_codigocupom` opcionais viram `cash_session_id`/`sale_id` se existirem.
  - `registrarUso`: contrato em `api-convencoes.md`.
- **Último acesso.** Pede a senha do próprio operador se o último login/validação tem mais de 60 minutos
  (`LIMITE_ULTIMO_ACESSO_MINUTOS`).

## Desvios do legado (e por quê)

| Desvio | Por quê |
|---|---|
| Senha errada no login = 200 `success:false` (era 401) | decisoes.md item 2: o 401 derrubava a tela de login. |
| Login valida o terminal (existe/ativo) e o grava no token | decisoes.md item 10; o legado não tinha terminal na sessão. |
| `/loja/pdv` vem do terminal e traz cidade/UF/CEP; CNPJ formatado | decisoes.md item 9 / multi-loja. O `.pas` só devolvia código, razão e CNPJ; o formato do CNPJ do Firebird não é conhecido, e o front só exibe. |
| Caixa esquecido de ontem vira `expired` ao abrir o novo | banco.md escolha 3 (uma sessão aberta por terminal). O legado abria outro por cima. |
| `POST /caixa/abertura` recusa (403) `codigoOperador` diferente do token | O caixa fica no nome de quem está logado; os dois fronts mandam o operador da sessão. |
| Balança devolve peso fixo configurável (era `Random*10`) | Teste reproduzível; adaptador real fica atrás da porta. |
| Comandas: uma linha por comanda | O `GROUP BY` por mesa/cliente do legado duplicava. |
| `/cliente/telefone` não encontrado = HTTP 404 com JSON | decisoes.md item 2. O front legado recebe o JSON e trata `success:false` como lista vazia, igual a antes. |
| `/cliente/consultar`: placa/marca-modelo não acham nada | O PDV não tem cadastro de veículos (herança do ERP). |
| Liberação gera registro e `id_liberacao`; etapa 2 confere operador diferente no servidor | decisoes.md item 8. No legado a checagem era só no front. |
| Família C devolve 500 no envelope C (`statuscode`/`msgerro`) | O Delphi devolvia `{status, mensagem}`, que o front não lê; manter a família é mais útil e o front também não quebra. |

## Testes

`npx vitest run src/modules/{auth,caixa,catalogo,cliente,hardware,liberacao,loja}` — 7 arquivos, 55 testes (domínio
puro + serviço/controller contra o `easypdv_test`). Dados próprios na faixa **100–199**
(`loja/dados-de-teste.ts`: terminais 101, 102, 110, 120, 130; operadores 150–152, supervisores/gerente de teste);
cada arquivo limpa o próprio terminal. Contas de cheque criadas pelo teste usam `account_code` `API1-*` e são apagadas.

## Pendências / a confirmar

- Prazo do "último acesso" (60 min) e a semântica exata do `/operador/ultimoacesso` no Delphi real.
- `tipo_senha` (sempre 1) e `str_codigocartao` (crachá) não são lidos pelo front.
- Liberação não expira por tempo (só pelo uso); se o negócio quiser validade, entra em `recusaDoUso`.
- `/cliente/documento` não encontrado devolve `success:true` + `data:{}` (o contrato tipa assim); confirmar se o Delphi mandava `success:false`.
