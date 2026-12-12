# Inventário de contratos HTTP do PDV legado (backend `/api`)

> Fonte: front React em `C:\Users\crist\Desktop\easyPDVvelho\src` (somente leitura) + controllers Delphi em
> `delphi-server/controllers/*.pas`. O backend Delphi real **não está no repositório**: só 9 controllers
> parciais (Auth, Balanca, Caixa, Comanda, Impressao, Loja, NFCe-stub, Produto, Venda-nova). Todo o resto
> foi inferido do que o front envia e lê.
>
> Convenções deste documento:
> - Caminhos de arquivo são relativos a `easyPDVvelho/` (ex.: `src/services/delphiApi.ts:182`).
> - "(inferido)" = não é leitura direta de código; é dedução.
> - "LIDO" = campo que o front de fato lê; "TIPADO" = só aparece na tipagem TS, o front não lê.
> - O serviço do agente TEF local (`https://localhost:4090/v2/*`) está em [`tef-local.md`](./tef-local.md).

---

## 0. Regras transversais (valem para todas as rotas)

### 0.1 Base URL
- `src/services/delphiApi.ts:5-16`: base = `VITE_DELPHI_SERVER_URL` (default `http://localhost:8888`),
  normalizada para terminar em `/api`. Toda rota abaixo é relativa a `/api`.
- `.env.example`: `VITE_DELPHI_SERVER_URL=http://localhost:8888`.
- O Delphi escuta em `8888` (`delphi-server/EasyPDVBackEnd.dpr:198,292`).

### 0.2 Headers enviados pelo front
`request()` (`src/services/delphiApi.ts:182-231`):
- `Content-Type: application/json` (sempre, inclusive em GET).
- `Authorization: Bearer <localStorage.authToken>` quando existe token.
- Exceções (fetch próprio, mesmo header): `emitirNFCe` (`:277-286`), `imprimirCupomNFCe` (`:487-495`),
  `cancelarNFCe` (`:632-640`). `verificarConexao` (`:672-681`, **não usado**) faz GET `/status` sem token.

### 0.3 Como o front interpreta status HTTP (CRÍTICO para compatibilidade)
`request()` (`src/services/delphiApi.ts:197-226`):
1. `response.ok` (2xx) → devolve `response.json()`.
2. **401** → apaga do localStorage `authToken`, `codigoOperador`, `nomeOperador`, `vendaAberta`, `caixaData` e
   faz `window.location.href = '/login'` (reload completo). **Isto vale para QUALQUER rota**, inclusive
   `POST /auth/login` com senha errada (o Delphi responde 401 para senha inválida — `AuthController.pas:247-255`
   — o que provoca reload da tela de login; ver §2).
3. Qualquer outro não-2xx: tenta `response.json()`; **se for um objeto JSON, DEVOLVE COMO SE FOSSE SUCESSO**
   (não lança). Só lança `Error("HTTP error! status: N")` (com `.status`) se o corpo não for JSON.
   - Consequência: o front decide sucesso/erro pelo campo `success` do corpo, quase nunca pelo status HTTP.
   - Consequência 2: ramos do front que testam `error.status === 404` ou `error.message.includes("404")`
     (ex.: `useClienteByTelefone.ts:44`, `VendaContext.tsx:74`, `Index.tsx:287`) **só disparam se o corpo
     de erro não for JSON**.
4. Exceção de rede (`Failed to fetch`) é relançada.

`delphiApi.get<T>(ep)` / `delphiApi.post<T>(ep, body)` (`:1456-1467`) embrulham o corpo em `{ data: <corpo> }`.
Os hooks leem `response.data.<campo>`; os métodos específicos devolvem o corpo cru.

### 0.4 Famílias de envelope de resposta (manter exatamente)
| Família | Forma | Rotas |
|---|---|---|
| A — "simples" | `{ success, erro?, ...campos no topo }` | `/auth/*`, `/loja/pdv`, `/caixa/*`, `/balanca/peso`, `/venda/nova`, `/motoboy/lista`, `/cliente/telefone` |
| B — camelCase | `{ success, statusCode, msgErro, data }` | `/cliente/documento`, `/cliente/consultar`, `/contas_bancarias`, `/venda/cliente/atualizar`, `/nfce/verificar`, `/nfce/validar-ncm`, `/nfce/emitir`, `/nfce/imprimir`, `/nfce/cancelar`, `/nfce/corrigir-ncm`, `/nfce/validar-ncm-cadastro` (+`status`,`msg`) |
| B' — camelCase sem `data` | `{ success, statusCode, msgErro, item, totais }` / `{..., n_controlecaixa,...}` | `/venda/item/add`, `PUT /venda/item`, `/venda/estornar` |
| C — minúsculo | `{ success, statuscode, msgerro, data? , ...}` | `/venda/formapagto*`, `/operador/*`, `/cbs/uf`, `/cidade`, `/nfce/formapagto`, `/venda/tef/*`, `/cliente/contabancaria/delete`, `/preferencias/*`, `/venda/aberta` (externo) |
| C' — minúsculo + `erro` | `{ success, statuscode, erro?, ... }` | `PUT /venda/desconto` |
| D — array cru | `[ {...}, ... ]` sem envelope | `/produtos/pdv`, `/comandas/pdv`, `/formapagto/pdv`, `/bancos`, `/adquirentecartao`, `/operadoracartao`, `/planocartao`, `/cliente/contasbancarias` |
| E — PascalCase aninhado | `venda: { Success, StatusCode, MsgErro, Header{N_...,STR_...}, Itens[] }` | dentro de `/venda/aberta` |

Erro não tratado no Delphi (middleware global, `delphi-server/src/utils/uRegisterGlobalErrorHandler.Pas`):
HTTP 500 `{ "status": 500, "mensagem": "<E.Message>" }` — **o front não lê `status`/`mensagem`**; cai no texto
genérico de cada tela.

### 0.5 CORS
- Delphi: `HorseCORS.AllowedOrigin('*').AllowedCredentials(True).AllowedHeaders('*')` + middleware OPTIONS que
  responde 204 com `Access-Control-Allow-Headers: Content-Type` (`EasyPDVBackEnd.dpr:146-174`). A V2 precisa
  aceitar `Authorization` e `Content-Type` no preflight, métodos `GET, POST, PUT, OPTIONS`.

### 0.6 localStorage (estado que o front guarda e envia de volta)
| Chave | Conteúdo | Gravado em | Lido em |
|---|---|---|---|
| `authToken` | string do token (`/auth/login`.token) | `AuthContext.tsx:60` | `delphiApi.ts:185` (header), `useAuth.ts:21`, `AbrirCaixaDialog.tsx:99` |
| `codigoOperador` | número como string | `AuthContext.tsx:61` | `AuthContext.tsx:36`, `useAuth.ts:22` |
| `nomeOperador` | string | `AuthContext.tsx:62` | idem |
| `caixaData` | JSON `{ n_controlecaixa, terminal:{codigo,nome}, dataAbertura }` | `useCaixaStatus.ts:42` (`setCaixaData`) | `getCaixaData()`, `ParcelamentoDialog.tsx:701,741` |
| `tefAtivo` | `"true"`/`"false"` | `useCaixaStatus.ts:44,70` | `getTEFAtivo` (definido, **nunca lido**) |
| `vendaAberta` | JSON `VendaData` `{ n_codigocupom, n_controlecaixa, d_data, cliente:{codigo,nome,documento,preferencia}, vendedor:{codigo,nome} }` | `VendaContext.tsx:60` | `VendaContext.tsx:47` |
| `formas-pagamento-preferencias` | JSON `{ preferencias:[{codigoFormaPagto,favorito,escondido,ordem}], versao:1 }` | `useFormasPagamentoPreferencias.ts:46` | `:29` (a fonte de verdade é a API) |
| `discountDialog_type`, `discountDialog_isDiscount` | preferências de UI | `DiscountDialog.tsx:69-70` | `:38,43` |
| `codigo_terminal` | **nunca gravado** | — | `SenhaLiberacaoDialog.tsx:196` (cai sempre no default `"7"` — bug) |

### 0.7 Identificadores recorrentes
- `n_controlecaixa` (int): id da sessão de caixa (TBL_CONTROLECAIXA). Vem de `/caixa/status` / `/caixa/abertura`.
- `n_codigocupom` (int): número da venda **dentro** do caixa (sequência `MAX+1` por `n_controlecaixa`,
  `VendaController.pas:127-140`). Chave natural da venda = (`n_controlecaixa`, `n_codigocupom`).
- `n_itemproduto` (int): sequência do item dentro da venda.
- `n_itemformapagto` (int) + `n_codigoareceber` (string): identificam um lançamento de pagamento.
- `codigo_terminal` / `cod_terminal` / `codigoTerminal`: terminal; o front pega de `caixaData.terminal.codigo`.
- `codigo_loja` / `CodigoLoja` / `codigoLoja`: de `/loja/pdv`.loja.codigoLoja.
- Cliente consumidor final: código `"9-9999"`, nome `"CONSUMIDOR"` (`VendaController.pas:189,217-218`; usado
  como default em `CheckoutScreen.tsx:554-562`).
- Datas: o front manda `"YYYY-MM-DDT00:00:00"` (sem fuso) na maioria das rotas de pagamento, calculado em UTC
  (`new Date().toISOString().split('T')[0]`) — à noite no fuso de Brasília dá o dia seguinte (bug, inferido).

### 0.8 Quadro-resumo (55 rotas)
| # | Método | Rota | Uso no front | Controller .pas? |
|---|---|---|---|---|
| 1 | GET | `/status` | sim | `.dpr` |
| 2 | GET | `/balanca/peso` | sim | `BalancaController.pas` (simulado) |
| 3 | GET | `/auth/usuario/:codigo` | sim | `AuthController.pas` |
| 4 | POST | `/auth/login` | sim | `AuthController.pas` |
| 5 | GET | `/loja/pdv` | sim | `LojaController.pas` (incompleto) |
| 6 | GET | `/caixa/status` | sim | `CaixaController.pas` |
| 7 | GET | `/caixa/abertura` | sim | — |
| 8 | POST | `/caixa/abertura` | sim | — |
| 9 | GET | `/produtos/pdv` | sim | `ProdutoController.pas` |
| 10 | GET | `/comandas/pdv` | sim | `ComandaController.pas` |
| 11 | POST | `/venda/nova` | sim | `VendaController.pas` |
| 12 | POST | `/venda/aberta` | sim | — |
| 13 | POST | `/venda/item/add` | sim | — |
| 14 | PUT | `/venda/item` | sim | — |
| 15 | PUT | `/venda/desconto` | sim | — |
| 16 | POST | `/venda/estornar` | sim | — |
| 17 | POST | `/venda/cliente/atualizar` | sim | — |
| 18 | GET | `/venda/formapagto` | sim | — |
| 19 | POST | `/venda/formapagto/add` | sim | — |
| 20 | POST | `/venda/formapagto/delete` | sim | — |
| 21 | POST | `/venda/formapagto/edit` | sim | — |
| 22 | POST | `/venda/formapagto/prazo` | sim | — |
| 23 | POST | `/venda/formapagto/credito/verificar` | sim | — |
| 24 | POST | `/formapagto/pdv` | sim | — |
| 25 | POST | `/preferencias/formapagto` | sim | — |
| 26 | POST | `/preferencias/formapagto/restaurar-padrao` | sim | — |
| 27 | GET | `/nfce/formapagto` | sim | — |
| 28 | GET | `/bancos` | sim | — |
| 29 | GET | `/contas_bancarias` | sim | — |
| 30 | GET | `/adquirentecartao` | sim | — |
| 31 | GET | `/operadoracartao` | sim | — |
| 32 | GET | `/planocartao` | sim | — |
| 33 | GET | `/cliente/documento` | sim | — |
| 34 | GET | `/cliente/telefone` | sim | — |
| 35 | POST | `/cliente/consultar` | sim | — |
| 36 | GET | `/cliente/contasbancarias` | sim | — |
| 37 | POST | `/cliente/contabancaria/delete` | sim | — |
| 38 | GET | `/cbs/uf` | sim | — |
| 39 | GET | `/cidade` | sim | — |
| 40 | GET | `/motoboy/lista` | sim | — |
| 41 | POST | `/operador/ultimoacesso` | sim | — |
| 42 | POST | `/operador/pedirsenha` | sim | — |
| 43 | POST | `/operador/validarsenha` | sim | — |
| 44 | POST | `/nfce/verificar` | sim | — |
| 45 | POST | `/nfce/validar-ncm` | sim | — |
| 46 | POST | `/nfce/validar-ncm-cadastro` | sim | — |
| 47 | POST | `/nfce/corrigir-ncm` | sim | — |
| 48 | POST | `/nfce/emitir` | sim | `NFCeController.pas` (**stub com contrato diferente**) |
| 49 | POST | `/nfce/imprimir` | sim | — |
| 50 | POST | `/nfce/cancelar` | sim | `NFCeController.pas` (**stub com contrato diferente**) |
| 51 | POST | `/venda/tef/ativar-pinpad` | sim | — |
| 52 | POST | `/venda/tef/finalizar-transacao` | sim | — |
| 53 | POST | `/venda/tef/cancelar-transacao` | sim | — |
| 54 | POST | `/venda/tef/reimprimir-comprovante` | sim | — |
| 55 | POST | `/impressao/cupom` | **não** (método `imprimirCupom` declarado e nunca chamado) | `ImpressaoController.pas` (simulado) |

Correções em relação à lista prévia: `/venda/item` é **PUT** (não GET); `/venda/item/add` é **POST**;
bandeiras = `GET /operadoracartao?str_id=`; plano = `GET /planocartao?...`; estados = `GET /cbs/uf`;
cidades = `GET /cidade?uf=`. Rotas que faltavam: `POST /venda/aberta`, `PUT /venda/desconto`,
`GET /venda/formapagto`.

---

## 1. Infra

### 1.1 `GET /status`
- **Chamada**: `useServerStatus` (`src/hooks/useServerStatus.ts:15`) via `delphiApi.get("/status")`, polling 15 s,
  `retry:false`. Consumido por `Header.tsx:35` e `ServerStatusAlert.tsx:7` (botão "tentar de novo" → `refetch`).
  Também `verificarConexao()` (`delphiApi.ts:672-681`, não usado).
- **Request**: sem corpo, sem parâmetros.
- **Resposta**: `{ "status": "online" }` (`EasyPDVBackEnd.dpr:189-193,269-273`). **O front não lê o corpo**:
  online = a promise resolveu (qualquer 2xx, ou não-2xx com corpo JSON!); offline = exceção.
- **Regra**: deve ser pública (sem auth). Atenção: um 401 aqui faria logout global — não proteger.

### 1.2 `GET /balanca/peso`
- **Chamada**: `delphiApi.capturarPesoBalanca` (`delphiApi.ts:234-236`) ← botão "Capturar Peso" em
  `src/pages/Index.tsx:1048`.
- **Request**: nenhum parâmetro.
- **Resposta sucesso**: `{ success: true, peso: number, unidade: "kg" }` (`BalancaController.pas:54-58`, peso simulado `Random*10`).
- **Erro**: `{ success: false, erro: string }` HTTP 500. Front lê `resultado.erro`.
- **LIDO**: `success`, `peso`, `unidade`, `erro`. Em exceção: toast "Servidor Delphi não está respondendo...".
- **Regra**: o peso só vira toast; **não alimenta a quantidade do item** (o front não usa o valor). Dispositivo
  serial/DLL no servidor (inferido) → na V2 é integração de hardware local.

### 1.3 `POST /impressao/cupom` (não usada)
- Declarada em `delphiApi.ts:451-465` (`imprimirCupom`), **nenhum chamador**.
- Body: `{ comanda: string, produtos:[{descricao, quantidade, valorUnitario, valorTotal}], total }`.
- Resposta: `{ success: true }` / `{ success:false, erro }` (`ImpressaoController.pas:99-113`, simulado).
- Recomendação: não implementar na V2 (ou só se a impressão não-fiscal de comanda voltar ao escopo).

---

## 2. Autenticação

### 2.1 `GET /auth/usuario/:codigo`
- **Chamada**: `src/pages/Login.tsx:56` (`handleVerificarUsuario`, etapa 1) via `delphiApi.get`.
- **Params**: `:codigo` = texto digitado no teclado numérico (string, sem validação além de não-vazio).
- **Resposta sucesso** (`AuthController.pas:147-152`): `{ success: true, codigoOperador: number, nomeOperador: string, foto: string(base64 ou "") }`.
- **Erros** (Delphi): 400 `{success:false, erro:"Código do usuário não informado"}`; 404 `{success:false, erro:"Usuário não encontrado"}`;
  403 `{success:false, erro:"Usuário inativo"}`; 500 `{success:false, erro:"Erro ao verificar usuário: ..."}`.
- **LIDO**: `success`, `codigoOperador`, `nomeOperador`, `foto` (exibido como avatar). Em erro o front lê
  `error.response?.data?.erro` (formato axios — **nunca existe com fetch**) → na prática, como o corpo é JSON,
  `request()` devolve o objeto, `success=false` e **nada é exibido** (falha silenciosa, bug do legado).
- **FB**: `TBL_OPERADOR(N_CODIGOOPERADOR, STR_NOMEOPERADOR, STR_FOTO, STR_ATIVO='S')`.
- **Regra**: rota pública. Operador inativo (`STR_ATIVO<>'S'`) não passa.

### 2.2 `POST /auth/login`
- **Chamada**: `src/pages/Login.tsx:100` (`handleValidarSenha`, etapa 2) via `delphiApi.post`.
- **Body**: `{ codigoOperador: number (de /auth/usuario), senha: string (texto digitado) }`. Ambos obrigatórios.
- **Resposta sucesso** (`AuthController.pas:264-269`): `{ success: true, token: string, codigoOperador: number, nomeOperador: string }`.
- **Erros**: 400 (corpo inválido / `codigoOperador` ausente / `senha` ausente ou vazia) `{success:false, erro}`;
  404 "Usuário não encontrado"; 403 "Usuário inativo"; **401 "Senha inválida"**; 500.
- **LIDO**: `success`, `token`, `codigoOperador`, `nomeOperador` → `AuthContext.setAuthData` grava no localStorage e
  navega para `/`.
- **Regras**:
  - Senha comparada como `UPPER(MD5(senha))` contra `TBL_OPERADOR.STR_SENHA` (`AuthController.pas:38-43,247`).
  - Token: pseudo-JWT `base64(header).base64(payload).MD5(...+'SECRET_KEY_CHANGE_THIS')`, payload
    `{codigoOperador, nomeOperador, exp: now+8h, iat}` (`:45-78`). O front trata o token como opaco.
  - **Compat**: senha errada → 401 → `request()` dispara logout + reload em `/login` (o usuário volta à etapa 1
    sem mensagem). Para melhorar sem quebrar o front antigo, a V2 pode responder 200 `{success:false, erro}`
    (o front antigo também não mostra nada nesse caso). Decidir.
  - Não há rota de logout no backend: `/encerrar` só limpa o localStorage (`useAuth.ts:38-46`, `pages/Logout.tsx`).
  - Nenhuma rota além destas duas aparenta validar o token no Delphi conhecido (inferido); na V2 todas as demais
    devem exigir Bearer (exceto `/status`).

---

## 3. Loja, terminal e caixa

### 3.1 `GET /loja/pdv`
- **Chamada**: `delphiApi.obterLojaLocal` (`delphiApi.ts:684-686`) ← `useLojaInfo` (`src/hooks/useLojaInfo.ts:8`,
  staleTime 1 h, retry 3). Consumido por `Index.tsx:62` (Header: razão social/CNPJ), `CheckoutScreen.tsx:146`,
  `DeliveryDialog.tsx:155`, `EmitirNFCeDialog.tsx:72`, `CartaoTEFDialog`, `CancelarTEFDialog`, `TEFAdminDialog`.
- **Request**: nenhum.
- **Resposta sucesso**: `{ success: true, loja: { codigoLoja: number, razaoSocial: string, cnpj: string, codigocidade?: string, cidade?: string, estado?: string, cep?: string } }`.
  - O `.pas` (`LojaController.pas:58-65`) só devolve `codigoLoja`, `razaoSocial`, `cnpj`. **O front também lê**
    `estado`, `cidade`, `codigocidade` (todo minúsculo!) no Delivery (`DeliveryDialog.tsx:231-238,471-479,493-500,512-519`)
    e `estado`, `cidade`, `cep` na NFC-e (`EmitirNFCeDialog.tsx:84-93`) para defaults de UF/cidade. A V2 deve devolver todos.
- **Erro**: 404 `{ success:false, erro:"Nenhuma loja local encontrada (str_lojalocal = 'S')" }`; 500 `{success:false, erro}`.
  `useLojaInfo` lança `Error(response.erro)` se `!success || !loja`.
- **FB**: `TBL_LOJA(n_codigoloja, str_razaosocial, str_cnpj, str_lojalocal='S')`.
- **Regra**: um PDV pertence a **uma** loja local (a linha com `str_lojalocal='S'`). Na V2 (multi-loja), a loja
  deve vir do terminal autenticado (inferido).
- Doc antiga cita `GET /api/loja/local` (`delphi-server/ENDPOINT_LOJA_README.md:11`) — nome obsoleto; o front usa `/loja/pdv`.

### 3.2 `GET /caixa/status`
- **Chamada**: `useCaixaStatus` (`src/hooks/useCaixaStatus.ts:81`), polling 30 s, retry 3. Usado em `Index.tsx:65`,
  `CaixaFechado.tsx` (invalidate).
- **Request**: nenhum. **O terminal NÃO é enviado** — o Delphi usa o terminal configurado no servidor
  (`TAppConfig.Instance.NomeTerminalSelecionado`, `CaixaController.pas:47`).
- **Resposta**:
  - aberto: `{ success: true, aberto: true, n_controlecaixa: number }`
  - fechado: `{ success: true, aberto: false }`
  - terminal não encontrado: HTTP 404 `{ success:false, erro:"Terminal não encontrado: X", aberto:false }`
  - erro: 500 `{ success:false, erro, aberto:false }`
- **LIDO**: `aberto`, `n_controlecaixa`. Se `aberto=false` → limpa `caixaData`. Se aberto e o
  `n_controlecaixa` difere do cache → chama `GET /caixa/abertura` e regrava `caixaData` com
  `{n_controlecaixa, terminal: dadosResponse.terminal, dataAbertura: hoje}` (`useCaixaStatus.ts:94-114`).
- **FB / regra** (`CaixaController.pas:50-87`):
  `SELECT FIRST 1 ... FROM tbl_controlecaixa WHERE str_tipocontrole='V' AND n_codigoterminal=? AND n_supervisorfechamento IS NULL AND d_abertura=CURRENT_DATE AND d_fechamento IS NULL ORDER BY n_controlecaixa DESC`.
  - **Caixa só é considerado aberto se foi aberto HOJE** (caixa de ontem não fechado = "fechado").
  - Terminal = `TBL_CADASTROTERMINAL.N_CODIGOTERMINAL` buscado por `STR_DESCRICAO = UPPER(nome configurado)`.
  - Na V2 o terminal precisa ser identificado por requisição (header/sessão/token) (inferido).

### 3.3 `GET /caixa/abertura`
- **Chamada**: `delphiApi.obterDadosAberturaCaixa` (`delphiApi.ts:704-715`) ← `AbrirCaixaDialog.tsx:39` (ao abrir o
  diálogo) e `useCaixaStatus.ts:101` (ressincronização do cache).
- **Request**: nenhum.
- **Resposta** (TIPADO): `{ success: boolean, terminal: { codigo: number, nome: string }, dataHoraServidor: string, proximoControleCaixa: number, saldoAnterior: number }`.
- **LIDO**: `success`, `terminal` (vai para `caixaData.terminal` → usado em TODO lugar como `codigo_terminal`),
  `dataHoraServidor`, `proximoControleCaixa`, `saldoAnterior` (exibidos no diálogo).
- **Erro**: exceção → toast "Erro ao carregar dados de abertura do caixa". `success=false` → silêncio.
- **Regra (inferido)**: `proximoControleCaixa` = próximo id da sessão; `saldoAnterior` = saldo final do último
  caixa do terminal. Formato de `dataHoraServidor` não verificado (string exibida).

### 3.4 `POST /caixa/abertura`
- **Chamada**: `delphiApi.abrirCaixa` (`delphiApi.ts:718-734`) ← `AbrirCaixaDialog.tsx:110` (`handleAbrirCaixa`).
- **Body**: `{ codigoOperador: number (AuthContext), suprimentoInicial: number (reais; digitado em centavos e /100, máx. 999.999,99) }`.
- **Pré-condição no front**: token e `codigoOperador` presentes; senão logout.
- **Resposta** (TIPADO): `{ success: boolean, caixa: { n_controlecaixa: number, terminal: { codigo, nome }, dataAbertura: string, horaAbertura: string } }`.
- **LIDO**: `success`, `caixa.n_controlecaixa`, `caixa.terminal`, `caixa.dataAbertura` → `setCaixaData` (e `tefAtivo=false`).
  `horaAbertura` não lido. Erro: só "Erro ao abrir o caixa" (não lê mensagem); `error.status===401` → logout.
- **Regra (inferido)**: insere `TBL_CONTROLECAIXA(str_tipocontrole='V', n_codigoterminal, n_codigooperador, d_abertura=hoje, ...)`
  e um movimento de suprimento inicial. Deve recusar se já existir caixa aberto hoje para o terminal.
  Doc antiga sugeria `POST /api/caixa/abrir` (`COMO_REGISTRAR_CAIXA_CONTROLLER.txt`) — o front usa `/caixa/abertura`.
- **Não existem no front**: fechamento de caixa, sangria, suprimento avulso (itens de menu em
  `AppSidebar.tsx:41-45` apontam para rotas SPA inexistentes).

---

## 4. Catálogo

### 4.1 `GET /produtos/pdv`
- **Chamada**: `delphiApi.obterProdutosPDV` (`delphiApi.ts:694-696`) ← `useProdutosPDV` (`src/hooks/useProdutosPDV.ts:20`).
- **Resposta**: **array cru** `[{ codigoProduto: number, codigoBarras: string, descricao: string, precoVenda: number, unidade: string, foto: string(base64 JPEG ou "") }]`
  (`ProdutoController.pas:85-121`). Erro: 500 `{ success:false, error }` (note `error`, não `erro`).
- **Mapeamento no front** (`useProdutosPDV.ts:6-14`): `id=String(codigoProduto)`, `name=descricao`, `price=precoVenda`,
  `unit=unidade`, `image="data:image/jpeg;base64,"+foto`. `codigoBarras` não é usado.
- **FB**: `tbl_produto p JOIN tbl_unidade u ON u.n_codigounidade=p.n_codigounidade WHERE p.str_excluido='N' AND p.str_mostrar_no_pdv='S' ORDER BY p.str_descricao`;
  foto em **outro banco** (`MIDIAS`): `tbl_produto.foto_produto` (blob) por `n_codigoproduto`.
- **Regras**: só produtos não excluídos e marcados para PDV; ordenação por descrição. Fotos em base64 dentro da
  lista (payload pesado — na V2, considerar URL separada mantendo o campo `foto`). Se a API falhar ou vier vazia,
  o front usa produtos **mock** (`Index.tsx:39-52,172`) — comportamento a remover.
- **Não há** busca por código de barras/descrição no backend: o campo de busca do front não filtra a grade
  (`searchQuery` não é aplicado — `Index.tsx:71,172`), só serve à mini-calculadora `N*M` (`SearchBar.tsx:90-107`).

### 4.2 `GET /comandas/pdv`
- **Chamada**: `delphiApi.obterComandasAbertas` (`delphiApi.ts:699-701`) ← `useComandasPDV` (`src/hooks/useComandasPDV.ts:8`), refetch 60 s.
- **Resposta**: **array cru** `[{ id: string, numeroComanda: string, numeroMesa: string, nomeCliente: string, tempoAberto: number(min), valorTotal: number }]`
  (`ComandaController.pas:74-94`). Erro: 500 com `[]`.
- **FB**: `tbl_comanda c JOIN tbl_mov_comanda m ON m.comanda=c.id_comanda WHERE c.str_excluido='N' AND c.status_comanda='A' AND m.status_comanda='A' GROUP BY c.id_comanda, m.comanda, m.str_numero_mesa, m.str_nome_cliente`;
  `valorTotal=SUM(m.n_total_item)`, `tempoAberto=MinutesBetween(now, MIN(m.d_h_movimento))`.
- **Uso**: só exibição em `CommandCard`; clique mostra toast (`Index.tsx:1084`). Filtro local por `numeroComanda`
  (`Index.tsx:300-302`). **Não há** importação da comanda para a venda. Fallback mock (`Index.tsx:54-59`).
- Atenção: o GROUP BY inclui mesa/cliente → uma comanda com movimentos de mesas diferentes aparece duplicada (bug do legado).

### 4.3 `POST /formapagto/pdv`
- **Chamada**: `useFormasPagamento` (`src/hooks/useFormasPagamento.ts:25`), staleTime 5 min; invalidado por
  `/preferencias/*`. Consumido por `CheckoutScreen.tsx:144`.
- **Body**: `{ codigoTerminal: 0, codigoOperador: 0 }` (sempre zero — o servidor deve resolver pelo contexto).
- **Resposta**: **array cru** `[{ codigoFormaPagto: number, descricao: string, permitir_troco: "S"|"N", ativa_cliente_venda: "S"|"N", favorito: "S"|"N", escondido: "S"|"N", ordem: number }]`.
  Erro: objeto `{ erro }`/`{ error }` → lista vazia.
- **Regra de códigos virtuais**: o backend devolve `-1` = "Cartão POS" e `-2` = "Cartão TEF"; o hook converte para
  **601** e **602** (`useFormasPagamento.ts:32-40`). Ver mapa completo de códigos em `entidades.md` §Forma de pagamento.
- O CheckoutScreen identifica "DINHEIRO" por `descricao === "DINHEIRO"` (default código 1) e "PIX" por
  `descricao === "PIX"` (default 104) (`CheckoutScreen.tsx:220-265`) → **descrições são parte do contrato**.
- Favorito/escondido/ordem vêm daqui (fonte de verdade), por terminal/operador (inferido).

### 4.4 `POST /preferencias/formapagto`
- **Chamada**: `useFormasPagamentoPreferencias.ts:73` (`toggleFavorito`) e `:124` (`toggleEscondido`), modo edição no Checkout.
- **Body**: `{ codigoFormaPagto: number, codigoTerminal: 0, codigoOperador: 0, favorito: "S"|"N", escondido: "S"|"N", ordem: number }`.
  - favoritar: `favorito="S"`, `escondido="N"`, `ordem = nº de favoritos atuais`; desfavoritar: `ordem=999`.
  - esconder: `escondido="S"`, `favorito="N"`, ordem mantida.
- **Resposta**: `{ success: boolean, msgerro?: string }`. LIDO: `success`, `msgerro`.
- **Efeito**: em sucesso grava no localStorage e invalida `formas-pagamento-pdv`.
- **Regra**: favorito e escondido são mutuamente exclusivos. Códigos 601/602 podem chegar aqui (são os
  convertidos) — o backend precisa aceitar 601/602 ou -1/-2 (ambiguidade; inferido: aceitar ambos).

### 4.5 `POST /preferencias/formapagto/restaurar-padrao`
- **Chamada**: `useFormasPagamentoPreferencias.ts:192` (`restaurarPadrao`).
- **Body**: `{ codigoTerminal: 0, codigoOperador: 0 }`.
- **Resposta**: `{ success, msgerro? }`. Em sucesso limpa localStorage e invalida a lista.

### 4.6 `GET /nfce/formapagto`
- **Chamada**: `useFormasPagamentoNFCe` (`src/hooks/useFormasPagamentoNFCe.ts:22`) ← `CupomEspecialDialog.tsx:43`.
- **Resposta**: `{ success: true, statuscode?, msgerro?, data: [{ str_codigo_formapgto: string, str_formapgto: string }] }`.
  Exige `success===true` e `data` array; senão lista vazia (lê `erro`/`msgerro` só para log).
- **Regra**: são os meios de pagamento fiscais (tabela `tPag` da NFC-e, ex. "01" Dinheiro, "03" Cartão de Crédito)
  (inferido). Usados pelo **cupom especial** (forma 7). `str_codigo_formapgto` é string numérica
  (o Checkout faz `parseInt`).

### 4.7 `GET /bancos`
- **Chamada**: `useBancos` (`src/hooks/useBancos.ts:13`) ← `ParcelamentoDialog.tsx:94` (select de banco do cheque).
- **Resposta**: **array cru** `[{ str_codigobanco: string, str_nomebanco: string }]` (código FEBRABAN, ex. "001").

### 4.8 `GET /contas_bancarias`
- **Chamada**: `useContasBancarias` (`src/hooks/useContasBancarias.ts:23`) ← `ParcelamentoDialog.tsx:93`
  (select "Conta Bancária", obrigatório para a forma 4).
- **Resposta**: `{ success: boolean, statusCode?, msgErro?, data?: { total: number, contas_bancarias: [{ codigo_contabanco: number, descricao_completa: string }] } }`.
  `!success || !data` → lista vazia.
- **Regra**: contas da **empresa** (destino do recebimento, ex. depósito/boleto), não do cliente. O código vai em
  `banco.CodContaBancaria` de `/venda/formapagto/add` (string → `parseInt`).

### 4.9 `GET /adquirentecartao`
- **Chamada**: `useAdquirentesCartao` (`src/hooks/useAdquirentesCartao.ts:14`) ← `CartaoPOSDialog.tsx:90`.
- **Resposta**: **array cru** `[{ str_id: string, str_adquirente: string, str_padrao: "S"|"N" }]`.
- **Regra**: o diálogo pré-seleciona o primeiro com `str_padrao==="S"` (`CartaoPOSDialog.tsx:198-206`). `str_id`
  vira `IDAdquirente` no pagamento.

### 4.10 `GET /operadoracartao?str_id={adquirenteId}` (bandeiras)
- **Chamada**: `useBandeirasCartao` (`src/hooks/useBandeirasCartao.ts:16-18`), só com adquirente selecionado ←
  `CartaoPOSDialog.tsx:104`.
- **Query**: `str_id` = `AdquirenteCartao.str_id`.
- **Resposta**: **array cru** `[{ n_codigoopcartao: string, str_descricao: string }]` (código **string**).
- **Regra**: uma só bandeira → auto-seleção (`CartaoPOSDialog.tsx:209-214`). `parseInt(n_codigoopcartao)` vira
  `CodigoOpCartao` no pagamento.

### 4.11 `GET /planocartao?n_codigoopcartao={bandeira}&str_id={adquirente}`
- **Chamada**: `usePlanoCartao` (`src/hooks/usePlanoCartao.ts:24-26`) ← `CartaoPOSDialog.tsx:132`.
- **Resposta**: **array cru** `[{ n_codigodcp: string, str_descricaodcp: string, n_parcela: string, n_tarifa: string, n_tipo_calculo_d_pgto: string, n_dias_pagto: string, n_codigocontabanco: string }]` — **tudo string**.
- **LIDO**: `n_codigodcp` (1 débito, 2 crédito à vista, 3 parcelado loja, 4 parcelado ADM) e `n_parcela`
  (opções de parcelas para DCP 3/4; fallback 2..12). Demais: TIPADO (regras financeiras do backend: tarifa MDR,
  dias para pagamento, conta de crédito) (inferido).
- **Regra**: habilita na UI só as opções de pagamento com DCP existente no plano (`CartaoPOSDialog.tsx:146-159`).

### 4.12 `GET /cbs/uf` (estados)
- **Chamada**: `delphiApi.getEstadosBrasileiros` (`delphiApi.ts:1379-1390`) ← `useEstadosBrasileiros`
  (`src/hooks/useEstadosBrasileiros.ts:14`) ← `DeliveryDialog.tsx:153` (refetch ao abrir), `EmitirNFCeDialog.tsx:70`.
- **Resposta**: `{ success, statuscode, msgerro, data: [{ codigo: number, sigla: string, nome: string }] }`.
- **Uso**: `sigla` é o value; exibe `"sigla - nome"`. Nome "cbs" sugere tabela de UF do módulo CBS/IBS (inferido).

### 4.13 `GET /cidade?uf={UF}`
- **Chamada**: `delphiApi.getCidadesPorEstado` (`delphiApi.ts:1393-1405`) ← `useCidadesPorEstado`
  (`src/hooks/useCidadesPorEstado.ts:15`), só com UF de 2 letras ← Delivery (`:154`) e NFC-e (`:71`).
- **Resposta**: `{ success, statuscode, msgerro, data: [{ str_codigocidade: string, str_estado: string, str_cidade: string, str_cep: string }] }`.
- **Atenção**: no Delivery o value é `str_codigocidade` (código IBGE, inferido); na NFC-e o value é o **nome**
  `str_cidade` e o código é achado por igualdade exata de nome (`EmitirNFCeDialog.tsx:96-106`) → nomes devem bater
  byte a byte com `/cliente/documento` e `/loja/pdv`. `str_cep` não é lido.

### 4.14 `GET /motoboy/lista`
- **Chamada**: `useMotoboys(enabled)` (`src/hooks/useMotoboys.ts:22`) ← `DeliveryDialog.tsx:156`.
- **Resposta**: `{ success: boolean, motoboys?: [{ codigoFuncionario: number, nomeCompleto: string }] }`
  → mapeado para `{codigo: String(codigoFuncionario), nome}`.
- **Regra**: motoboy = funcionário (inferido: cadastro de funcionários com função entregador).

---

## 5. Clientes

### 5.1 `GET /cliente/documento?doc={digitos}&tipo=CPF|CNPJ`
- **Chamada**: `delphiApi.buscarClientePorDocumento` (`delphiApi.ts:689-691`) ← `EmitirNFCeDialog.tsx:146`, disparo
  automático quando o documento tem 11/14 dígitos e passa em `validarCPFouCNPJ` (`:121-141`).
- **Query**: `doc` só dígitos (sem URL-encode), `tipo` `"CPF"` ou `"CNPJ"`.
- **Resposta**: `{ success, statusCode, msgErro, data: ClienteInfo | {} }` com
  `ClienteInfo = { codigo_cliente, nome_cliente, endereco, numero, bairro, complemento, documento, tipo_docto, cep, codigo_cidade, cidade, estado }` (todos string) (`delphiApi.ts:50-70`).
- **LIDO**: teste `'codigo_cliente' in response.data`; `nome_cliente, endereco, numero, bairro, complemento, cep, estado, cidade`.
- **Regra**: não encontrado → **`data: {}`** (objeto vazio, não null, não 404 sem corpo). Erros são ignorados em silêncio.

### 5.2 `GET /cliente/telefone?telefone={digitos}`
- **Chamada**: `buscarClientePorTelefone` (`src/hooks/useClienteByTelefone.ts:32-34`) ← `DeliveryDialog.tsx:402`
  (exige ≥10 dígitos, `:392-398`).
- **Resposta**: `{ success: boolean, clientes?: [{ codigoCliente, nome, endereco, numero, bairro, complemento, codigoCidade, cidade, estado }], erro?, statuscode?, msgerro? }` (camelCase nos itens).
- **Regra**: `success=false` → lista vazia (não encontrado). 0 → modo "inserir"; 1 → preenche; >1 → passo de seleção.
  `bairro` passa por `trim()` (CHAR do Firebird com espaços — inferido). Um telefone pode ter vários clientes/endereços.

### 5.3 `POST /cliente/consultar`
- **Chamada**: `delphiApi.consultarClientes` (`delphiApi.ts:1407-1453`) ← `CustomerSearchDialog.tsx:347` (F9, usado no
  Index, no Parcelamento para dono de cheque).
- **Body** (sempre o objeto completo, `CustomerSearchDialog.tsx:52-66`):
  `{ ativo:"S", excluido:"N", razao_social_ou_nome, razao_social:"", nome_cliente:"", palavra_chave, cpf, cnpj, codigo_cliente, codigo_interno:"", placa_veiculo, telefone, marca_modelo }`
  - Só **um** filtro preenchido por vez (preencher um zera os outros, `:313-326`); valores em MAIÚSCULAS.
  - `telefone` vai **formatado** `"(11) 99999-9999"`; `cpf`/`cnpj` vão como digitados (com máscara).
  - Exige ao menos um filtro além de `ativo`/`excluido` (`:333-344`).
- **Resposta**: `{ success, statusCode, msgErro?, error?, data?: { total, clientes: [...] } }`. Campos de cliente LIDOS:
  `codigo_cliente, fantasia_conjunta, razao_nome, cnpj_cpf, ie_rg, endereco, end_numero, bairro, cidade, estado, cep, fone1, fone2, fone3, status_cliente, ativo_inativo ("ATIVO"/...), fisico_juridico ("F"/"J"), obs, credito, status_credito ("L" liberado, "N" negativado, "B" bloqueado, "I" inativo), cliente_desde (string formatada), deconto_a_vista, deconto_a_prazo` (grafia "deconto" sem "s" — manter).
  Os campos a partir de `fisico_juridico` **não estão tipados** no delphiApi mas são lidos. Erro: só `error` é lido (`:356`).
- **Devolve ao chamador**: `{ id: codigo_cliente, name: razao_nome || fantasia_conjunta, cpf: cnpj_cpf, phone: fone1, status_credito, obs }`.
- Filtros `placa_veiculo`/`marca_modelo` indicam cadastro de veículos do ERP (herdado; inferido).

### 5.4 `GET /cliente/contasbancarias?codigo_cliente={codigo}`
- **Chamada**: `ParcelamentoDialog.tsx:501` (`carregarContaBancaria`, automático no passo 3 para formas 2/3, ao escolher
  dono do cheque e após delete) e `:1309` (botão "Trocar conta"). Via `delphiApi.get`.
- **Query**: `codigo_cliente` = dono do cheque (forma 3) ou `vendaAberta.cliente.codigo` (forma 2). Sem URL-encode.
- **Resposta**: **array cru** `[{ codigo_contabanco: number, str_codigoconta?: string, str_agencia, str_agencia_digito, str_conta, str_conta_digito, str_codigobanco, str_nomebanco, str_comp (default "018"), str_c1 }]`.
  Se vier objeto (ex. `{success:false}`) o front trata como 0 contas → devolver `[]`.
- **Regra**: contas (de cheque) **do cliente**. 0 → digitação de conta nova; 1 → auto-preenche; >1 → `SelecionarContaBancariaDialog`.

### 5.5 `POST /cliente/contabancaria/delete`
- **Chamada**: `SelecionarContaBancariaDialog.tsx:99-105` (`handleDelete`, após confirmação).
- **Body**: `{ "STR_CODIGOCONTA": "<str_codigoconta>" }` (chave em MAIÚSCULAS; só enviado se existir).
- **Resposta**: `{ success, statuscode, msgerro }`. Sucesso → toast + recarrega contas.

### 5.6 `POST /venda/cliente/atualizar`
- **Chamada**: `delphiApi.atualizarClienteVenda` (`delphiApi.ts:1275-1294`) ← `Index.tsx:1164` (seleção no CustomerSearchDialog
  com venda aberta).
- **Body**: `{ n_controlecaixa: caixaData.n_controlecaixa, n_codigocupom: vendaAberta.n_codigocupom, codigo_cliente: string }`.
- **Resposta**: `{ success, statusCode, msgErro, data: { mensagem, n_controlecaixa, n_codigocupom, codigo_cliente } | null }`.
  LIDO: `success`, `data.mensagem` (toast), `msgErro`.
- **Regras**:
  - Sem venda aberta, o cliente só fica na UI (não há chamada) e **não** é aplicado quando a venda é criada depois (bug, inferido).
  - Em sucesso o front grava `vendaAberta.cliente = {codigo, nome, documento: customer.cpf, preferencia: 'E'}`.
  - **Bloqueio**: não troca cliente se já houver pagamentos lançados (`Index.tsx:959-967,983-991`, front-only; a V2 deve validar no servidor).
  - O backend provavelmente reavalia preços/descontos do cliente (`deconto_a_vista`) (inferido — não há retorno de totais).

---

## 6. Venda (cupom) e itens

### 6.1 `POST /venda/nova`
- **Chamada**: `delphiApi.novaVenda` (`delphiApi.ts:737-756`) ← `AppSidebar.tsx:117` (menu "Nova Venda", habilitado só com
  caixa aberto e sem venda aberta) e `Index.tsx:355` (abertura automática ao adicionar o 1º produto).
- **Body**: `{ n_controlecaixa: number, n_codigooperador: number }` (o Delphi **ignora** `n_codigooperador` e usa o operador do caixa).
- **Resposta sucesso** (HTTP **201**, `VendaController.pas:209-226`):
  `{ success: true, n_codigocupom: number, str_codigocupom: "000001", n_controlecaixa: number, d_data: "yyyy-mm-ddThh:nn:ss", cliente: { codigo: "9-9999", nome: "CONSUMIDOR" }, vendedor: { codigo: number, nome: "OPERADOR" } }`.
  - O front também lê `cliente.documento` e `cliente.preferencia` (via `as any`, default `''`) — incluir.
  - `str_codigocupom` não é lido.
- **Erros**: 400 "JSON inválido..." / "Caixa não está aberto ou controle inválido"; 404 "Terminal não encontrado: X"; 500. Formato `{success:false, erro}`. LIDO: `erro`.
- **Regras** (FB, `VendaController.pas:88-206`):
  - Valida caixa aberto **hoje** para o terminal e com o `n_controlecaixa` informado.
  - `n_codigocupom = MAX(N_CODIGOCUPOM)+1 WHERE N_CONTROLECAIXA=?` (sequência por caixa; sem lock — corrida possível).
  - INSERT em `TBL_VENDACUPOM` com `N_OPERACAO=1`, `STR_CODIGOCLIENTE='9-9999'`, `STR_CODIGOCUPOM=format('%6.6d')`,
    `STR_ESTORNADO='N'`, `STR_SENDO_ALTERADO='A'`, `STR_EXECUTADO_BAIXA_ESTOQUE='N'`, `STR_BAIXA_ESTOQUE='N'`,
    `STR_ARREDONDA_TRUNCA='T'`, `STR_TABELA='1'`, todos os totais 0, `N_CODIGOVENDEDOR=operador`, `STR_MOV_ESTOQUE_FISCAL='N'`.
  - Uma venda aberta por caixa por vez (o front bloqueia "Nova Venda" se há `vendaAberta`; o servidor deveria garantir — inferido).

### 6.2 `POST /venda/aberta` (recuperar venda em andamento)
- **Chamada**: `delphiApi.verificarVendaAberta` (`delphiApi.ts:791-852`) via `VendaContext.verificarVendaAberta`
  (`src/contexts/VendaContext.tsx:70`) ← `Index.tsx:193` (sempre que o caixa abre/refresh), `CancelarVendaModal.tsx:63`
  (total para exibir), `CheckoutScreen` após delivery (add/delete).
- **Body**: `{ "N_ControleCaixa": number }` (PascalCase).
- **Resposta** (C + E):
```jsonc
{
  "success": true, "statuscode": 200, "msgerro": "",
  "venda": {
    "Success": true, "StatusCode": 200, "MsgErro": "",
    "Header": {
      "N_CodigoCupom": 12, "N_ControleCaixa": 345, "D_Data": "2025-01-01T10:00:00",
      "N_CodigoOperador": 1, "N_CodigoVendedor": 1, "NomeVendedor": "FULANO",
      "STR_CodigoCliente": "9-9999", "STR_Cliente": "CONSUMIDOR",
      "STR_DoctoCliente": "", "STR_PreferenciaCliente": ""        // LIDOS, não tipados
    },
    "Itens": [{
      "n_itemproduto": 1, "n_codigoproduto": 10, "str_codigoproduto": "789...", "str_descricao": "X",
      "str_estornado": "N", "foto_base64": "...",
      "valores": { "quantidade": 1, "preco_unitario_bruto": 5, "preco_unitario_liquido": 5,
                   "total_item_bruto": 5, "desconto": 0, "acrescimo": 0, "total_item_liquido": 5 }
    }]
  },
  "totais": { /* bloco TotaisVenda — ver 6.7 */ }
}
```
- **LIDO** (`Index.tsx:197-279`): `venda.Success`, `venda.Header.*` (todos acima), `venda.Itens[]` (todos), `totais.totais.*`, `totais.descontos.*`.
  Item: `id = str_codigoproduto` (**atenção: no add o id é `String(n_codigoproduto)`** — inconsistência do legado),
  `price = preco_unitario_liquido`, `estornado = str_estornado==="S"`; itens ordenados por `n_itemproduto` desc.
- **Regra de "não há venda aberta"** (CRÍTICO): o front só limpa o estado se
  `venda.Success===false` **ou** `venda.Header.N_CodigoCupom <= 0` (`Index.tsx:197,280-284`). Se a V2 devolver
  `{success:false}` sem `venda`, o acesso `response.venda.Success` lança TypeError e o estado **não** é limpo.
  → Responder 200 `{ success:true, statuscode:200, msgerro:"", venda:{ Success:false, StatusCode:404, MsgErro:"...", Header:{ N_CodigoCupom:0 }, Itens:[] }, totais:null }` (inferido; formato seguro para o front antigo).
- Itens estornados vêm na lista (marcados `str_estornado="S"`), não são removidos.
- Usado após delivery para ler o cliente gravado pelo delivery e o novo total com frete (`CheckoutScreen.tsx:1069-1104`).

### 6.3 `POST /venda/item/add`
- **Chamada**: `delphiApi.adicionarItemVenda` (`delphiApi.ts:855-906`) ← `Index.tsx:458` (fila de produtos; quando o produto não
  está no carrinho ou só existe estornado).
- **Body**: `{ n_controlecaixa: number (caixaStatus), n_codigocupom: number, n_codigoproduto: number (Number(product.id)), quantidade: number (default 1; via teclado ou "N*M") }`.
  **Preço não é enviado** → o servidor determina (tabela de preço/cliente).
- **Resposta** (B'):
```jsonc
{ "success": true, "statusCode": 200, "msgErro": "",
  "item": { "n_controlecaixa":1, "n_codigocupom":1, "n_itemproduto":3, "n_codigoproduto":10,
            "str_codigoproduto":"789...", "str_descricao":"X",
            "valores": { "quantidade":1, "preco_unitario_bruto":5, "preco_unitario_liquido":5,
                         "total_item_bruto":5, "desconto":0, "acrescimo":0, "total_item_liquido":5 } },
  "totais": { /* TotaisVenda */ } }
```
- **LIDO**: `success`, `item.*` (todos), `totais.success` (só atualiza totais se `true`), `totais.totais.*`, `totais.descontos.*`, `msgErro`.
- **Regras**: produtos são enviados **um por vez** em fila (`Index.tsx:305-326`); cada add pode criar novo `n_itemproduto`.
  O desconto geral vigente é rateado no novo item pelo backend (inferido, pois devolve `desconto` por item).

### 6.4 `PUT /venda/item` (alterar quantidade / estornar item)
- **Chamada**: `delphiApi.atualizarItemVenda` (`delphiApi.ts:909-963`) ← `Index.tsx:400` (somar quantidade quando o produto já está
  no carrinho), `:574` (alterar quantidade no carrinho), `:659` (remover = estornar).
- **Body**: `{ n_controlecaixa, n_codigocupom, n_itemproduto, n_codigoproduto, quantidade: number, preco: 0.00, estorno: "N"|"S" }`.
  - alterar: `quantidade` = **nova quantidade total** (não delta), `estorno:"N"`.
  - estornar: `quantidade: 0`, `preco: 0`, `estorno:"S"`.
  - `preco` é sempre 0 → significa "manter preço do servidor" (inferido). Quantidade ≤ 0 no front vira estorno.
- **Resposta**: idêntica ao 6.3 (`{success, statusCode, msgErro, item, totais}`). No estorno o front só exige `success`
  (item pode não vir) e marca `estornado=true` localmente.
- **Regra**: estorno de item é lógico (`str_estornado='S'`), item permanece na venda. Não pede senha de liberação no front
  (o legado Delphi desktop costuma pedir — inferido; avaliar `/operador/pedirsenha` com outro `codigo_operacao`).

### 6.5 `PUT /venda/desconto` (desconto/acréscimo geral)
- **Chamada**: `delphiApi.aplicarDescontoAcrescimo` (`delphiApi.ts:1296-1376`) ← `Index.tsx:752` (`handleApplyDiscount`, via
  `DiscountDialog` F7 no `Cart`).
- **Body**: `{ n_controlecaixa, n_codigocupom, tipo_operacao: "DESCONTO"|"ACRESCIMO", tipo_desconto: "%"|"R$", n_desc_acre_porc_geral: number, n_desc_acre_dinh_geral: number }`
  - `%` → `n_desc_acre_porc_geral=valor`, `dinh=0`; `R$` → o inverso. Valor sempre **positivo**; o sinal vem de `tipo_operacao`.
  - "Remover desconto" = `onApply(0,'value',true)` → `DESCONTO`, `R$`, 0 (`DiscountDialog.tsx:79`).
- **Resposta** (C'):
  `{ success, statuscode, erro?, desconto_aplicado?: {n_controlecaixa, n_codigocupom, n_desc_acre_porc_geral, n_desc_acre_dinh_geral}, totais?: TotaisVenda, totais_recalculados?: TotaisVenda, itens?: [ItemVenda + success] }`.
- **LIDO**: `success`, **`totais_recalculados`** (obrigatório para o front aplicar — `totais` é ignorado), `itens[]` (casados por
  `n_itemproduto`; `price = preco_unitario_bruto`), `erro` (não `msgErro`/`msgerro`).
- **Regras**: desconto é rateado entre os itens pelo backend; `descontos.desc_acre_*` com **sinal**: negativo = desconto,
  positivo = acréscimo (`Cart.tsx:52-70`). `str_tipo_desconto` = `"%"` ou `"R$"`. Não há limite de desconto nem senha no front
  (inferido: regra a definir no servidor).

### 6.6 `POST /venda/estornar` (cancelar venda)
- **Chamada**: `delphiApi.estornarVenda` (`delphiApi.ts:966-987`) ← `CancelarVendaModal.tsx:110` (menu "Cancelar Venda").
- **Body**: `{ n_controlecaixa, n_codigocupom, n_codigooperador: codigoOperador, n_codigooperador_liberacao: codigoOperador (o mesmo!), motivo_cancelamento: string (trim, 15..300 chars — zod, :21-24) }`.
- **Resposta**: `{ success, statusCode, msgErro, n_controlecaixa, n_codigocupom, operacao, n_codigooperador, n_codigooperador_liberacao, motivo_cancelamento }`. LIDO: `success`, `msgErro`.
- **Regras**: em sucesso `fecharVenda()` limpa `vendaAberta`. Não há senha de liberação no front (o campo `n_codigooperador_liberacao`
  sugere que deveria haver). **Não** cancela TEF nem NFC-e automaticamente; não verifica pagamentos (inferido: servidor deve
  recusar se houver TEF aprovado não cancelado ou NFC-e autorizada).

### 6.7 Bloco `TotaisVenda` (reutilizado em 6.2, 6.3, 6.4, 6.5)
```jsonc
{ "success": true, "n_controlecaixa": 1, "n_codigocupom": 1,
  "totais":    { "total_bruto": 10, "total_liquido": 9, "total_custo": 4, "total_outros_receb": 0,
                 "qtd_itens": 2, "qtd_mercadorias": 3 },
  "descontos": { "desc_acre_porc_prod": -10, "desc_acre_dinh_prod": -1,
                 "desc_acre_porc_serv": 0, "desc_acre_dinh_serv": 0, "str_tipo_desconto": "%" } }
```
- `total_liquido` é o **total a pagar** usado no Checkout (`Index.tsx:867`). `qtd_itens` = linhas não estornadas,
  `qtd_mercadorias` = soma de quantidades (inferido pela UI, `Cart.tsx:156-162`). `_prod`/`_serv` = produtos vs. serviços
  (inferido). `total_outros_receb` provavelmente inclui frete/taxa de entrega (inferido).

### 6.8 Finalização da venda (NÃO existe rota)
- `handleConfirmSale` (`Index.tsx:837-857`) só limpa o estado local e mostra toast; **não chama o backend, não chama `fecharVenda()`**.
  `vendaAberta` continua no localStorage e o próximo produto usa o mesmo cupom, até um refresh trazer
  `/venda/aberta` "sem venda" (inferido: no legado a venda é fechada no servidor como efeito colateral de `/nfce/emitir`).
  **Decisão necessária na V2**: rota explícita de finalização (ex. `POST /venda/finalizar`) e regra de quitação.

---

## 7. Pagamentos da venda

### 7.1 `GET /venda/formapagto?n_controlecaixa={}&n_codigocupom={}`
- **Chamada**: `delphiApi.consultarFormasPagamento` (`delphiApi.ts:1167-1218`) ← `CheckoutScreen.tsx:366` (`carregarFormasPagamento`: ao montar,
  ao mudar a venda, evento `online`, após add/delete/edit, após TEF) e `Index.tsx:140` (flag `hasPayments`).
- **Resposta** (C): `{ success, statuscode, msgerro, data: PagamentoLancado[] }`, onde cada elemento é **uma parcela**:
```jsonc
{
  "base": { "N_ControleCaixa":1, "N_CodigoCupom":1, "N_Cod_FormaPagto":4, "N_ItemFormaPagto":1,
            "Valor": 50.0, "STR_DescFormaPagto":"BOLETO", "N_CodigoAReceber":"000123" },
  "parcelamento": { "ItemParcela":1, "StrParcela":"01/03", "Prazo":30, "DataVencimento":"2025-02-01T00:00:00",
                    "NumeroDocumento":"...", "NumeroDocumentoDigito":"...", "NossoNumero":"..." },
  "banco": { "CodContaBancaria":1, "CodigoBanco":"001", "Agencia":"1234", "Conta":"...", "NomeBanco":"BB", "CodigoConta":"..." },
  "tef": { "NSU":"", "Autorizacao":"", "IDAdquirente":"", "CodigoDCP":0, "DescricaoDCP":"", "OperadoraCartao":"",
           "Adquirente":"", "CodPixE2E":"", "TefVinculado":"" },
  "cheque": { "CodigoClienteDonoCH":"", "ClienteDonoCH":"" },              // opcional
  "delivery": {                                                              // opcional, LIDO e NÃO tipado
    "Observacao":"", "FormaPagtoTexto":"DINHEIRO", "ValorParaTroco":0, "Entrega":"", "ValorEntrega":0,
    "CodigoMotoboy":0, "NomeMotoboy":"", "TotalFrete":0, "Status":"", "StatusTexto":"",
    "Cliente": { "CodigoCliente":"", "NomeCliente":"", "Documento":"", "TipoDocto":"", "Endereco":"", "Numero":"",
                 "Bairro":"", "Complemento":"", "Cep":"", "CodigoCidade":"", "Cidade":"", "Estado":"" } }
}
```
- **LIDO** (`CheckoutScreen.tsx:376-436`): `base.*` (todos), `parcelamento.*` (todos), `banco.{CodContaBancaria,CodigoBanco,Agencia,Conta,NomeBanco}`,
  `cheque.*`, `tef.{DescricaoDCP,OperadoraCartao,Adquirente,NSU,Autorizacao,TefVinculado}`, `delivery.*`. TIPADO não lido:
  `banco.CodigoConta`, `tef.IDAdquirente`, `tef.CodigoDCP`, `tef.CodPixE2E`.
- **Regras**:
  - Tipo de ícone por **texto** de `STR_DescFormaPagto`: contém "dinheiro" → money; "cartão/cartao" → card; "pix" → pix.
  - `ItemParcela` é a **chave de agrupamento** das parcelas de um mesmo lançamento no `PaymentCardRenderer` (`:92-98`) → deve ser igual
    em todas as parcelas de um lançamento (inferido; o nome sugere o contrário — confirmar).
  - Lista vazia → `data: []` com `success:true`. `statuscode === 400` com `success:false` é tratado como silencioso.
  - Pagamento TEF com `NSU` e `TefVinculado` não vazios → exclusão exige cancelamento TEF antes.

### 7.2 `POST /venda/formapagto/add`
- **Chamada**: `delphiApi.adicionarFormaPagamento` (`delphiApi.ts:990-1140`), 7 pontos no `CheckoutScreen`:
  `:697` (botão "R" dinheiro), `:805` (cartão POS), `:893` (parcelamento/prazo/cheque/PIX/demais), `:952` (cupom especial 7),
  `:1029` (delivery 103/17), `:1169` (modal genérico: dinheiro e outras sem diálogo), `:1856` ("R" de forma vinda da API, código 1).
- **Body enviado** (o método recebe um objeto plano e reorganiza; **todos os blocos vão sempre**, com defaults):
```jsonc
{
  "base": { "N_ControleCaixa": 1, "N_CodigoCupom": 1, "N_Cod_FormaPagto": 1, "Valor": 10.0,
            "FormaPagtoCupomEspecial": 0 },
  "parcelamento": { "FoiInformado": false, "AtivarEntrada": false, "PrazoDiasEntrada": 0, "DataEntradaISO": "",
                    "Parcelas": 1, "PrazoDias": 0, "DataVencimento": "2025-01-01T00:00:00",
                    "ManterMesmoDiaMes": true },
  "banco": { "CodContaBancaria": 0, "CodigoConta": "", "CodigoBanco": "", "Agencia": "", "Digito": "" },
  "cheque": { "C1": "", "Conta": "", "C2": "", "Comp": "", "NumeroCheque": "", "C3": "",
              "StatusConta": "BROWSE", "ClienteDonoCH": "" },
  "tef": { "FoiInformado": false, "TefPos": "", "Autorizacao": "", "NSU": "", "IDAdquirente": "",
           "CodigoDCP": 0, "CodigoOpCartao": 0 },
  "delivery": { "FoiInformado": false, "Observacao": "", "FormaPagtoTexto": "", "ValorParaTroco": 0,
                "TaxaEntrega": 0, "ValorPago": 0, "CodigoMotoboy": 0, "StatusCliente": "BROWSE",
                "CodigoCliente": "", "NomeCliente": "", "CodigoCidade": "", "Endereco": "", "Bairro": "",
                "Complemento": "", "Telefone": "", "NumeroEndereco": "", "CodigoLoja": 0 }
}
```
  Defaults/armadilhas do construtor (`delphiApi.ts:1057-1120`):
  - `ManterMesmoDiaMes: dados.ManterMesmoDiaMes || true` → **sempre `true`** (bug).
  - `tef.TefPos` é **string**: `String(TefPos)` ou `String(tef_pos)` ou `""`.
  - Campos aceitos pelo método mas **descartados** (nunca chegam ao servidor): `Adquirente`, `Bandeira`, `OpcaoPagamento`, `CvDocNsu`,
    `CupomEspecialCodigo`, `CupomEspecialDescricao`.
- **Valores por cenário**:
  | Cenário | `N_Cod_FormaPagto` | Blocos preenchidos |
  |---|---|---|
  | Dinheiro (modal ou "R") | 1 (ou código da forma "DINHEIRO") | base (Valor pode exceder o restante = troco), `Parcelas:1`, `PrazoDias:0`, `DataVencimento:hoje` |
  | Outras sem diálogo (modal genérico) | código da forma | idem, `tef.TefPos = tef_pos` da forma |
  | Cartão POS | 601 | `Parcelas = data.parcelas`; `tef.{FoiInformado: TefPos===1, TefPos:"1"\|"0", Autorizacao, NSU (=CV/DOC/NSU digitado), IDAdquirente (str_id), CodigoDCP 1..4, CodigoOpCartao}` |
  | Parcelamento / prazo / boleto / crediário / PIX | código da forma | `parcelamento.{FoiInformado:true, AtivarEntrada, PrazoDiasEntrada, DataEntradaISO, Parcelas, PrazoDias, DataVencimento (1º venc.)}`, `banco.CodContaBancaria` |
  | Cheque (2) / cheque de terceiro (3) | 2 / 3 | + `banco.{CodigoConta (str_codigoconta), CodigoBanco, Agencia, Digito}`, `cheque.{C1, Conta, C2, Comp, NumeroCheque, C3, StatusConta INSERT\|UPDATE\|BROWSE (default INSERT), ClienteDonoCH}` |
  | Cupom especial | 7 | `base.FormaPagtoCupomEspecial = parseInt(str_codigo_formapgto)` |
  | Delivery | 103 ou 17 | `delivery.{FoiInformado:true, Observacao, FormaPagtoTexto (descrição em maiúsculas), ValorParaTroco, TaxaEntrega, ValorPago, CodigoMotoboy, StatusCliente INSERT\|EDIT\|BROWSE, CodigoCliente, NomeCliente, CodigoCidade, Endereco, Bairro, Complemento, Telefone (dígitos), NumeroEndereco, CodigoLoja}` |
  | Cartão TEF | — | **não usa esta rota**: gravado por `/venda/tef/finalizar-transacao` (inferido) |
- **Resposta** (C): `{ success, statuscode, msgerro, n_controlecaixa, n_codigocupom, n_cod_formapagto, str_descformapagto, valor, parcelas, prazodias, datavencimento, n_itemformapagto, n_codigoareceber }`.
  LIDO: `success`, `msgerro`, `str_descformapagto`, `valor`, `n_cod_formapagto`, `n_itemformapagto`, `n_codigoareceber`, `parcelas`, `prazodias`, `datavencimento`.
  Nos cenários "R"/dinheiro o front acrescenta localmente sem recarregar; nos demais recarrega 7.1.
- **Erros**: se `msgerro` contém "FOREIGN KEY" ou "STR_CODIGOCONTA" o front troca por "requer configuração de conta bancária"
  (`CheckoutScreen.tsx:735,1210,1892`) → mensagens de FK do banco vazam hoje.
- **Regras de negócio** (front + inferido):
  - O backend **gera todas as parcelas** a partir de uma chamada (`CheckoutScreen.tsx:854`), incluindo entrada, datas, "mesmo dia do mês".
  - Troco: dinheiro pode exceder o restante; formas com `permitir_troco="N"` não (validado só no front).
  - Cliente obrigatório (`ativa_cliente_venda="S"`): não pode ser `9-9999` (front-only).
  - Delivery pode **criar/editar cliente** (StatusCliente) e **trocar o cliente da venda**; a taxa de entrega altera o total da venda.
  - Cheque: backend cadastra/atualiza a conta do cliente conforme `StatusConta` (inferido).
  - Liberação de crédito por senha (ver 9.x) **não é informada** nesta rota (falha de auditoria do legado).

### 7.3 `POST /venda/formapagto/delete`
- **Chamada**: `delphiApi.deletarFormaPagamento` (`delphiApi.ts:1143-1164`) ← `CheckoutScreen.tsx:1301` (`executarExclusaoPagamento`).
- **Body**: `{ n_controlecaixa, n_codigocupom, n_cod_formapagto, n_itemformapagto, n_codigoareceber: string ("" permitido só p/ forma 7) }`.
- **Resposta**: `{ success, statuscode, msgerro, operacao, n_controlecaixa, n_codigocupom, n_itemformapagto, n_cod_formapagto, n_codigoareceber }`. LIDO: `success`, `msgerro`.
- **Regras**:
  - A lixeira apaga o **grupo** (lançamento) usando a 1ª parcela (`PaymentCardRenderer.tsx:621`) → backend remove todas as parcelas do `n_codigoareceber`/`n_itemformapagto` (inferido).
  - Cartão TEF com `NSU`+`TefVinculado` → antes passa por `CancelarTEFDialog` (cancelamento no pinpad + `/venda/tef/cancelar-transacao`), só depois delete.
  - Delivery (103/17) → após delete o front relê `/venda/aberta` (frete removido do total).

### 7.4 `POST /venda/formapagto/edit`
- **Chamada**: `delphiApi.editarFormaPagamento` (`delphiApi.ts:1221-1247`) ← `CheckoutScreen.tsx:1408` (`EditPaymentDialog.onSave`).
- **Body** (PascalCase): `{ N_ControleCaixa, N_CodigoCupom, N_ItemFormaPagto, N_CodigoAReceber, Valor, DataVencimento, NumeroDocumento, CodContaBancaria? }`.
  - `DataVencimento` aqui é **ISO completo com fuso** (`Date.toISOString()`, hora 12:00 local → "…T15:00:00.000Z"), diferente das outras rotas.
  - `prazodias` é calculado no diálogo mas **não enviado**.
- **Resposta**: `{ success, statuscode, msgerro, n_controlecaixa?, n_codigocupom?, n_itemformapagto?, n_codigoareceber?, valor?, datavencimento?, numerodocumento?, codcontabancaria? }`. LIDO: `success`, `msgerro`.
- **Regra**: edita uma parcela (valor, vencimento, nº documento). Edição não disponível para dinheiro (`method!=='money'`).
  Alterar valor de uma parcela muda o total pago (o servidor deve validar consistência — inferido).

### 7.5 `POST /venda/formapagto/prazo`
- **Chamada**: `delphiApi.consultarPrazoParcelamento` (`delphiApi.ts:1250-1272`) ← `CheckoutScreen.tsx:554` (`consultarPrazoEAbrirParcelamento`,
  antes de abrir o `ParcelamentoDialog`).
- **Body**: `{ n_cod_forma_pagto, parcela: 1, ultimo_prazo: 0, prazo_base: 0, valor_entrada: 0, str_codigocliente: customerCode || "9-9999", n_codigodetalhespagto: 0 }`.
- **Resposta**: `{ success, statuscode, msgerro, data: { prazo: number, qtde_parcelas: number, data_hoje: string(ISO), ativa_forma_cad?: boolean } }`.
  `ativa_forma_cad` é LIDO (`ParcelamentoDialog.tsx:45,86`) e não tipado: `true` trava entrada e nº de parcelas no cadastro da forma.
- **Erro**: diálogo abre mesmo assim com prazo 28 e 1 parcela. `data_hoje` é a **data do servidor** usada como base de cálculo.
- **Regra**: prazo/parcelas padrão vêm do cadastro da forma e/ou do cliente (inferido pelos parâmetros).

### 7.6 `POST /venda/formapagto/credito/verificar`
- **Chamada**: `delphiApi.verificarCreditoFormaPagamento` (`delphiApi.ts:759-788`) ← `ParcelamentoDialog.tsx:632` (Confirmar do passo 3; **toda** forma que passa pelo Parcelamento).
- **Body**: `{ str_codigocliente: vendaAberta.cliente.codigo, n_cod_forma_pagto, valor_validar: number, credito_abreviado: false, n_controlecaixa, n_codigocupom, n_controleorcamento: 0, n_codigoorcamento: 0, qtdade_parcelas_forma_pagto, valor_total_compra, foi_digitado_senha_liberacao_credito: false, foi_digitado_senha_liberacao_credito_fp: false }`.
- **Resposta**: `{ success, statuscode, msgerro, data: { autorizado: boolean, precisa_confirmacao: boolean, codigo_credito: number, mensagem: string (pode conter \n), mensagens_detalhe: string[] } }`.
- **Decisão do front** (`ParcelamentoDialog.tsx:647-666`): `!success` → toast `msgerro`; `autorizado && !precisa_confirmacao` → confirma;
  `precisa_confirmacao` → alerta "Restrição de Crédito" com opção "Liberar mediante senha" (fluxo 9.x, operação 26); senão → "Crédito não autorizado".
- **Regras**: limite de crédito/negativação/bloqueio do cliente por forma (inferido). Sempre usa o cliente da venda (mesmo em cheque de terceiro).
  `codigo_credito` não lido. Após liberação por senha o front **não** reverifica.

---

## 8. Cartão TEF (backend)

> As chamadas ao pinpad/agente local estão em `tef-local.md`. Aqui só as rotas do backend.

### 8.1 `POST /venda/tef/ativar-pinpad`
- **Chamada**: `delphiApi.ativarPinpadTEF` (`delphiApi.ts:1470-1488`) ← `CartaoTEFDialog.tsx:99` (ao abrir), `CancelarTEFDialog.tsx:77`,
  `TEFAdminDialog.tsx:121` (ao abrir) e `:253` (carga de tabelas).
- **Body**: `{ codigo_terminal: caixaData.terminal.codigo, CodigoLoja: lojaInfo.codigoLoja }` (capitalização mista).
- **Resposta**: `{ success, statuscode, msgerro, codigo_terminal, CodigoLoja, modelo_tef, titulo_solucao_tef, aditum_token, pinpad_body }`.
  - LIDO: `success`, `msgerro`, `titulo_solucao_tef` (título; default "Solução TEF"), `aditum_token` (vai **cru** no header
    `Authorization` do agente local, sem "Bearer"), `pinpad_body` (**string JSON** → `JSON.parse` → corpo de `POST /v2/pinpad/init`:
    `{applicationName, applicationVersion, cnpj, activationCode, contactless, pinpadMessages:{approvedMessage, declinedMessage, initializationMessage, processingMessage}}`).
  - TIPADO não lido: `modelo_tef`, ecos de `codigo_terminal`/`CodigoLoja`.
- **Regra**: o backend guarda por terminal/loja a configuração Aditum (token, activation code) (inferido). **Segredo**: o token
  vai ao navegador; a V2 deve tratar como credencial sensível (não logar).

### 8.2 `POST /venda/tef/finalizar-transacao`
- **Chamada**: `delphiApi.finalizarTransacaoTEF` (`delphiApi.ts:1728-1763`) ← `CartaoTEFDialog.tsx:361`, só após aprovação + confirmação no agente.
- **Body**: `{ N_ControleCaixa: caixaData.n_controlecaixa, N_CodigoCupom: vendaAberta.n_codigocupom, CodigoLoja, origem_venda: "PDV", valor: charge.amount/100, tef_nsu: charge.nsu||"", tef_cod_autorizacao: charge.authorizationCode||"", tef_bandeira: charge.brand||"", tef_tipo_transacao: "DEBITO"|"CREDITO_AVISTA"|"CREDITO_PARCELADO_LOJA"|"CREDITO_PARCELADO_ADM", tef_qtd_parcelas: charge.installmentNumber||n, tef_payload: <objeto completo retornado por /v2/charge/authorization> }`.
- **Resposta**: `{ success, statuscode, msgerro, N_ControleCaixa, N_CodigoCupom, CodigoLoja, transacao_aprovada }`. LIDO: `success`, `msgerro`.
- **Regras**:
  - Esta rota **cria o pagamento TEF na venda** (o front não chama `/formapagto/add` para TEF; recarrega 7.1 em `onPaymentSuccess`) (inferido forte).
  - Falha aqui **não desfaz** a transação já confirmada no adquirente: só toast; o diálogo fecha em 1,5 s. → V2 precisa de idempotência por NSU e reconciliação.
  - `tef_payload` deve ser persistido íntegro (JSON) — contém comprovantes (`merchantReceipt`, `cardholderReceipt`).

### 8.3 `POST /venda/tef/cancelar-transacao`
- **Chamada**: `delphiApi.gravarCancelamentoTEF` (`delphiApi.ts:1766-1805`) ← `CancelarTEFDialog.tsx:217`, após cancelamento confirmado no agente.
- **Body**: mesmo formato do 8.2, com `N_ControleCaixa`/`N_CodigoCupom` das props, `CodigoLoja: lojaInfo?.codigoLoja || 1`, `valor: transacao.valor`,
  `tef_nsu`, `tef_cod_autorizacao`, `tef_bandeira`, `tef_tipo_transacao` com **outro vocabulário**: `"DEBITO"`, `"CREDITO_PARCELADO_LOJA_{n}X"`,
  `"CREDITO_PARCELADO_ADM_{n}X"`, `"CREDITO_PARCELADO_{n}X"`, `"CREDITO_AVISTA"` (derivado de `DescricaoDCP`, `CancelarTEFDialog.tsx:274-295`),
  `tef_payload: { canceled, charge, errors: [], status }`.
- **Resposta**: `{ success, statuscode, msgerro, N_ControleCaixa?, N_CodigoCupom?, CodigoLoja?, transacao_aprovada? }`. Exceção vira
  `{success:false, statuscode:500, msgerro}` no próprio delphiApi. Falha é tolerada (só toast) e o fluxo segue para `/venda/formapagto/delete`.

### 8.4 `POST /venda/tef/reimprimir-comprovante`
- **Chamada**: `delphiApi.reimprimirComprovanteTEF` (`delphiApi.ts:2132-2146`) ← `TEFAdminDialog.tsx:475` (pendente), `:531` (por NSU), `:643` (após cancelamento administrativo).
- **Body**: `{ tef_nsu: string (como digitado, sem padding; ou merchantChargeId.slice(-9)), tef_payload: <charge cru do agente> }`.
- **Resposta**: `{ success, statuscode?, msgerro?, tef_nsu?, reimpressao_ok? }`. LIDO: `success` **e** `reimpressao_ok` (ambos true), `msgerro`.
- **Regra**: o backend imprime (ESC/POS) os comprovantes contidos no payload (inferido). Cancelamento/confirmação/reversal feitos no
  administrativo **não** são gravados no backend (lacuna do legado).

---

## 9. Senha de liberação (operador/supervisor)

### 9.1 `POST /operador/ultimoacesso`
- **Chamada**: `delphiApi.verificarUltimoAcesso` (`delphiApi.ts:527-554`) ← `ParcelamentoDialog.tsx:713` (`handleConfirmarComRestricao`).
- **Body**: `{ codigo_terminal: caixaData.terminal.codigo, entrada_sistema: false }`.
- **Resposta** (mesmo formato de 9.2):
```jsonc
{ "success": true, "statuscode": 200, "msgerro": "",
  "data": { "precisa_senha": true, "tipo_senha": 1, "mensagem": "...", "observacao_senha": "...",
            "codigo_nivel_acesso": 5, "str_descr_nivel_acesso": "SUPERVISOR", "ativaduplliberacao": "S",
            "operadores": [{ "n_codigooperador": 2, "str_nome": "X", "str_codigocartao": "",
                             "str_desativar_dupla_liberacao": "N" }] } }
```
- **LIDO**: `success`, `msgerro`, `data.precisa_senha`, `mensagem`, `observacao_senha`, `codigo_nivel_acesso`, `str_descr_nivel_acesso`,
  `ativaduplliberacao`, `operadores[]`. Não lidos: `tipo_senha`, `str_codigocartao`.
- **Regra**: revalida o operador logado quando o "último acesso" expirou (inferido) antes de pedir senha de supervisor.
  `precisa_senha=false` → segue direto para 9.2.

### 9.2 `POST /operador/pedirsenha`
- **Chamada**: `delphiApi.pedirSenha` (`delphiApi.ts:557-586`) ← `ParcelamentoDialog.tsx:753` (`pedirSenhaLiberacaoCredito`).
- **Body**: `{ codigo_operacao: 26, observacao_senha: "Liberação de Crédito", codigo_terminal: caixaData.terminal.codigo, leitor_biometrico_terminal: "N" }`.
  Único `codigo_operacao` usado no front: **26 = Liberação de Crédito**.
- **Resposta**: idêntica a 9.1. `precisa_senha=false` → operação liberada sem senha.
- **Regra**: a lista `operadores` = quem tem nível de acesso para a operação; `ativaduplliberacao="S"` exige dois autorizadores
  (exceto operador com `str_desativar_dupla_liberacao="S"`).

### 9.3 `POST /operador/validarsenha`
- **Chamada**: `delphiApi.validarSenha` (`delphiApi.ts:589-611`) ← `SenhaLiberacaoDialog.tsx:198`.
- **Body**: `{ codigo_terminal: parseInt(localStorage.codigo_terminal || "7") (BUG: sempre 7), codigo_operador_digitado: number, senha_digitada: string (em claro), codigo_nivel_acesso?: number, ok_leitor_biometrico: false, etapa: 1|2 }`.
- **Resposta**: `{ success, statuscode, msgerro, data: { autorizado: boolean, cod_operador_autorizador: number, nome_operador_autorizador: string, mensagem: string } }`.
  LIDO: `success`, `data.autorizado`, `data.mensagem`, `msgerro`. Não lidos: `cod_operador_autorizador`, `nome_operador_autorizador`.
- **Regras**: o operador digitado precisa estar na lista `operadores` (validação local); dupla liberação = etapa 1 e etapa 2 com
  operadores **diferentes** (checado no front, `:170-187`). Senha comparada como no login (MD5 maiúsculo, inferido).
  Na V2: usar o terminal da sessão, registrar o autorizador e emitir um "comprovante de liberação" a ser enviado em `/venda/formapagto/add`.

---

## 10. NFC-e

### 10.1 `POST /nfce/verificar`
- **Chamada**: `delphiApi.verificarNFCe` (`delphiApi.ts:323-354`) ← `CheckoutScreen.tsx:1481` (botão "Emite NFC-e", habilitado com venda quitada e ≥1 pagamento).
- **Body**: `{ n_controlecaixa: vendaAberta.n_controlecaixa, n_codigocupom, codigo_loja: lojaInfo.codigoLoja, codigo_terminal: caixaData.terminal.codigo }`.
- **Resposta** (B): `{ success, statusCode, msgErro, data: { ja_emitida: boolean, n_controlecaixa, n_codigocupom, destinatario?, numero_nfce?, chave_acesso? (44 dígitos), datahora_emissao? (ISO, passado a new Date), tempo_desde_emissao? (texto pronto), minutos_desde_emissao?, data_emissao?, modelo?, serie?, total_nota? (number), cstat?, alerta_certificado? } }`.
- **Regras**:
  - **`statusCode === 403` (no corpo) = "Certificado Digital Vencido"** (toast 10 s). Usar HTTP 403 (não 401!).
  - `ja_emitida=true` → `NFCeJaEmitidaDialog` (imprimir / cancelar / e-mail não implementado).
  - `ja_emitida=false` → guarda `alerta_certificado` (ex. "vence em N dias") e segue para 10.2.

### 10.2 `POST /nfce/validar-ncm`
- **Chamada**: `delphiApi.validarNCM` (`delphiApi.ts:357-393`) ← `CheckoutScreen.tsx:1518`.
- **Body**: `{ n_controlecaixa, n_codigocupom, codigo_loja, codigo_terminal, n_controleorcamento: 0, n_codigoorcamento: 0 }`.
- **Resposta**: `{ success, statusCode, msgErro, data: { n_controlecaixa, n_codigocupom, n_controleorcamento, n_codigoorcamento, tem_pendencias: boolean, total_itens_pendentes: number, itens: [{ n_codigoproduto, str_codigoproduto, str_descricao, str_ncm, n_totalitem: number, n_controlecaixa, n_codigocupom, n_controleorcamento, n_codigoorcamento, n_itemproduto }] } }`.
- **Regra**: o front **não checa `success`**; lê `data.tem_pendencias` direto (sem `data` → catch genérico) → sempre devolver `data`.
  Pendência = NCM vazio/inválido/inativo no cadastro de NCM (inferido). Com pendência abre `ValidarNCMDialog`.

### 10.3 `POST /nfce/validar-ncm-cadastro`
- **Chamada**: `delphiApi.validarNCMCadastro` (`delphiApi.ts:396-415`) ← `ValidarNCMDialog.tsx:85` (debounce 500 ms, só com 8 dígitos).
- **Body**: `{ ncm: "<8 dígitos sem máscara>" }`.
- **Resposta**: `{ success, statusCode?, status?, msgErro?, msg?, data?: { ncm_informado, ncm_formatado ("9999.99.99"), existe_no_cadastro: boolean, ativo: boolean, vigencia_fim?: string, mensagem: string } }`.
  LIDO: `success`, `data.ativo` (válido ⇔ `ativo===true`), `data.mensagem`, `data.ncm_formatado`; erro: `msg || msgErro`.

### 10.4 `POST /nfce/corrigir-ncm`
- **Chamada**: `delphiApi.corrigirNCMs` (`delphiApi.ts:417-448`) ← `ValidarNCMDialog.tsx:221` ("Corrigir Todos").
- **Body**: `{ itens: [{ n_codigoproduto, ncm (8 dígitos), n_controlecaixa, n_codigocupom, n_itemproduto, n_controleorcamento, n_codigoorcamento, n_itemorcamento (sempre 0 na prática) }] }` — só os NCMs editados e já validados.
- **Resposta**: `{ success, statusCode?, msgErro?, erro?, data?: { itens_recebidos, itens_atualizados, itens_com_erro, erros?: [{ index, n_codigoproduto, erro }] } }`.
  LIDO: `success`, `erro || msgErro`, `data.itens_com_erro`, `itens_atualizados`, `itens_recebidos`, `erros[].{n_codigoproduto, erro}`.
- **Regra**: atualiza o NCM **no cadastro do produto** e no item do cupom (inferido pelos campos). Depois a emissão continua.

### 10.5 `POST /nfce/emitir` (timeout 60 s no front)
- **Chamada**: `delphiApi.emitirNFCe` (`delphiApi.ts:239-320`, fetch próprio com `AbortController` 60 s) ← `CheckoutScreen.tsx:1647` (`handleEmitirNFCe`, a partir do `EmitirNFCeDialog`).
- **Body**:
```jsonc
{ "n_controlecaixa": 1,            // de caixaData (não de vendaAberta)
  "n_codigocupom": 1,
  "cod_terminal": 7,               // ATENÇÃO: "cod_terminal" aqui; "codigo_terminal" nas demais
  "codigo_loja": 1,
  "tipo_impressao": "completa",    // "completa" | "resumida" | "email" | "nenhuma" (form usa "sem" → "nenhuma")
  "fp_cupom_especial": 0,          // sempre 0
  // opcionais, só se preenchidos:
  "email": "x@y.com", "documento": "12345678909", "nome_cliente": "FULANO",
  "incluir_endereco_entrega": true, "endereco": "...", "numero": "...", "complemento": "...",
  "bairro": "...", "cidade": "SAO PAULO", "uf": "SP", "cep": "01001000", "cod_cidade": "3550308" }
```
- **Resposta** (B): `{ success, statusCode?, msgErro?, erro?, data?: { n_controlecaixa, n_codigocupom, msg, tipo_impressao?, documento?, numero_nfe?, icms_total_nota? (STRING com vírgula decimal, ex. "1,23") } }`.
- **Regras / compat**:
  - O front compara **texto exato**: `data.msg === "NFC-e emitida com sucesso."` **e** `tipo_impressao === "nenhuma"` → abre `NFCeSuccessDialog`;
    caso contrário só toast com `data.msg`. Erro: `msgErro || erro`.
  - `icms_total_nota` precisa ser string (o front faz `.replace(',', '.')`).
  - Timeout é sintetizado no front `{success:false, statusCode:408, msgErro:"Timeout..."}` → a V2 deve responder < 60 s ou ser assíncrona com idempotência (o reenvio não pode duplicar a nota).
  - A emissão **não** finaliza a venda no front (ver 6.8). Provavelmente o legado fecha a venda/baixa estoque aqui (inferido).
  - `informacoesAdicionais` do formulário **não é enviado** (perdido).
  - O stub `NFCeController.pas:40-124` espera `{produtos[], valorTotal, formaPagamento, cpfCliente}` e responde `{success, chaveAcesso, protocolo, xml}` — **contrato obsoleto, ignorar**.

### 10.6 `POST /nfce/imprimir`
- **Chamada**: `delphiApi.imprimirCupomNFCe` (`delphiApi.ts:468-524`, fetch próprio; exceção vira `{success:false, statusCode:500, msgErro:"Erro ao conectar com o servidor"}`)
  ← `CheckoutScreen.tsx:1706` (do `NFCeSuccessDialog`) e `:1755` (NFC-e já emitida).
- **Body**: `{ n_controlecaixa, n_codigocupom, codigo_loja, codigo_terminal, tipo_impressao: "completa"|"resumida"|"email"|"nenhuma" }`.
  Em `:1706` `tipo_impressao = nfceSuccessData.tipo_impressao || 'completa'` — que na prática é `"nenhuma"` (bug/intenção a confirmar).
- **Resposta**: `{ success, statusCode?, msgErro?, erro?, data?: { n_controlecaixa, n_codigocupom, msg, tipo_impressao } }`. LIDO: `success`, `data.msg`, `msgErro || erro`.

### 10.7 `POST /nfce/cancelar`
- **Chamada**: `delphiApi.cancelarNFCe` (`delphiApi.ts:614-669`, fetch próprio) ← `CheckoutScreen.tsx:1803` (NFC-e já emitida).
- **Body**: `{ n_controlecaixa, n_codigocupom, codigo_loja, codigo_terminal, justificativa: string (15..255 chars, `NFCeJaEmitidaDialog.tsx:174-198`) }`. **Não envia `chaveAcesso`**.
- **Resposta**: `{ success, statusCode?, msgErro?, error?, data?: { n_controlecaixa, n_codigocupom, msg } }`. Erro lido: `msgErro || error` (aqui `error`, não `erro`).
- **Regras**: prazo legal de cancelamento é responsabilidade do servidor (o front não valida). Em sucesso o front só fecha o diálogo
  (não estorna a venda, não recarrega). O stub `.pas` (`:126-190`) usa `chaveAcesso` — obsoleto.
