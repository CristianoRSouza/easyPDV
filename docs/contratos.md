# Contratos HTTP — `@easypdv/shared`

Fonte única dos formatos de requisição e resposta, em Zod 4, usada pela API (validação na borda e tipo da saída) e pelo web (tipo do cliente). Código em `packages/shared/src/contratos/`, reexportado por `packages/shared/src/index.ts`.

Base: `docs/inventario/rotas.md`, `docs/inventario/tef-local.md` e `docs/decisoes.md`, conferidos com o front legado (`easyPDVvelho/src/services/delphiApi.ts`, hooks e componentes).

## Como usar

```ts
import { ROTAS, vendaItemAddRequisicao, type VendaItemAddResposta } from "@easypdv/shared";

// API (controller): valida a entrada e obtém a saída já normalizada
const corpo = vendaItemAddRequisicao.parse(req.body); // quantidade "2" → 2

// web: mesma string de rota e mesmo tipo
fetch(`/api${ROTAS.vendaItemAdd.caminho}`, { method: ROTAS.vendaItemAdd.metodo, ... });
```

- **Nomes**: para cada rota `<nome>Requisicao` (corpo em POST/PUT, query em GET), `<nome>Params` (parâmetros de caminho), `<nome>Resposta` (sucesso) e `<nome>Erro` (falha, quando a rota tem erro em formato próprio ou de família). Tipos: `<Nome>Requisicao` = `z.infer` (o que a API recebe depois do parse); `<Nome>RequisicaoEntrada` = `z.input` (o que o cliente pode mandar); `<Nome>Resposta`, `<Nome>Erro` = `z.infer`.
- **`ROTAS`** (backend, relativo a `PREFIXO_API = "/api"`) e **`ROTAS_AGENTE_TEF`** (relativo a `BASE_AGENTE_TEF = "https://localhost:4090/v2"`): `{ metodo, caminho, familia, publica?, nova?, params?, requisicao?, resposta, erro? }`. `montarCaminho(caminho, params)` troca os `:x`.
- **Requisições tolerantes** (decisoes.md item 6): números aceitos como string (`"12"`, `"10,50"`), flags `true`/`false`/`"S"`/`"N"`, datas `YYYY-MM-DD`, `YYYY-MM-DDTHH:mm:ss` e ISO completo com fuso, campos extras descartados (não dão erro). Defaults iguais aos do construtor do `delphiApi`. Campos novos da V2 são todos opcionais.
- **Respostas**: `z.object` comum (não strict). Descrevem tudo o que o front lê; o que pode não vir é opcional. `success` é `true` na `Resposta` e `false` no `Erro`.
- **Constantes**: `FORMA_PAGTO` (1, 2, 3, 7, 103, 104, -1/-2 ↔ 601/602), `DESCRICAO_FORMA` ("DINHEIRO", "PIX"), `MSG_NFCE_EMITIDA`, `TIPOS_IMPRESSAO`, `TIPOS_TRANSACAO_TEF`, `TIPOS_EVENTO_TEF`, `OPERACAO_LIBERACAO.LIBERACAO_CREDITO` (26), `CODIGO_TEF_JA_CANCELADA` (-1950), `CLIENTE_CONSUMIDOR`.
- **Blocos comuns** (`comum.ts`): `totaisVenda`, `itemVenda`, `valoresItemVenda`, `erroFamiliaA/B/C/CLinha`, `erroGlobal` (`{ status, mensagem }`, HTTP 500 não tratado).

## Famílias de envelope

| Família | Forma | Erro |
|---|---|---|
| A | `{ success, ...campos no topo }` | `{ success:false, erro }` |
| B | `{ success, statusCode, msgErro, data }` | `{ success:false, statusCode, msgErro }` |
| B' | `{ success, statusCode, msgErro, item, totais }` ou campos no topo | igual a B |
| C | `{ success, statuscode, msgerro, data? , ...}` | `{ success:false, statuscode, msgerro }` |
| C' | `{ success, statuscode, erro?, ... }` | `{ success:false, statuscode, erro }` |
| D | array cru `[...]` | varia (ver a rota) |
| C+E | C por fora, PascalCase (`Success`, `Header`, `Itens`) em `venda` | C |
| agente | formato do agente Aditum (objetos "loose": campos extras mantidos) | `errors[]` |

## Rotas do backend (`/api`) — 57

| # | Método | Rota | Esquemas | Família | Observações |
|---|---|---|---|---|---|
| 1 | GET | `/status` | `statusResposta` | livre | Pública. `{ status: "online" }`; o front não lê o corpo. |
| 2 | GET | `/balanca/peso` | `balancaPesoResposta`, `balancaPesoErro` | A | Peso só vira toast. |
| 3 | POST | `/impressao/cupom` | `impressaoCupomRequisicao`, `impressaoCupomResposta`, `impressaoCupomErro` | A | Declarada no legado, nunca chamada. |
| 4 | GET | `/auth/usuario/:codigo` | `authUsuarioParams`, `authUsuarioResposta`, `authUsuarioErro` | A | Pública. |
| 5 | POST | `/auth/login` | `authLoginRequisicao`, `authLoginResposta`, `authLoginErro` | A | Pública. Senha errada → 200 `{success:false, erro}` (decisoes 2). `codigo_terminal` opcional (V2, decisoes 10). |
| 6 | GET | `/loja/pdv` | `lojaPdvResposta`, `lojaPdvErro` | A | `codigocidade`, `cidade`, `estado`, `cep` em minúsculo (decisoes 9). |
| 7 | GET | `/caixa/status` | `caixaStatusResposta`, `caixaStatusErro` | A | União por `aberto`; erro traz `aberto:false`. |
| 8 | GET | `/caixa/abertura` | `caixaAberturaDadosResposta`, `caixaAberturaDadosErro` | A | |
| 9 | POST | `/caixa/abertura` | `caixaAbrirRequisicao`, `caixaAbrirResposta`, `caixaAbrirErro` | A | `suprimentoInicial` 0..999.999,99. |
| 10 | GET | `/produtos/pdv` | `produtosPdvResposta`, `produtosPdvErro` | D | Erro usa `error` (não `erro`). V2: campo opcional `fotoUrl` (URL de `public.products.image_url`); `foto` vai `""` (decisoes.md item 12). |
| 11 | GET | `/comandas/pdv` | `comandasPdvResposta`, `comandasPdvErro` | D | Erro = `[]`. |
| 12 | POST | `/formapagto/pdv` | `formasPagamentoPdvRequisicao`, `formasPagamentoPdvResposta`, `formasPagamentoPdvErro` | D | Corpo `{0,0}`; API devolve -1/-2 (front converte para 601/602). |
| 13 | POST | `/preferencias/formapagto` | `preferenciasFormaPagtoRequisicao`, `preferenciasFormaPagtoResposta`, `preferenciasFormaPagtoErro` | C | Aceita 601/602 e -1/-2. Favorito e escondido exclusivos. |
| 14 | POST | `/preferencias/formapagto/restaurar-padrao` | `preferenciasRestaurarPadraoRequisicao`, `…Resposta`, `…Erro` | C | |
| 15 | GET | `/nfce/formapagto` | `nfceFormasPagamentoResposta`, `nfceFormasPagamentoErro` | C | `str_codigo_formapgto` string ("01"). |
| 16 | GET | `/bancos` | `bancosResposta` | D | |
| 17 | GET | `/contas_bancarias` | `contasBancariasResposta`, `contasBancariasErro` | B | Contas da empresa. |
| 18 | GET | `/adquirentecartao` | `adquirentesCartaoResposta` | D | |
| 19 | GET | `/operadoracartao?str_id=` | `operadorasCartaoRequisicao`, `operadorasCartaoResposta` | D | `n_codigoopcartao` string. |
| 20 | GET | `/planocartao?n_codigoopcartao=&str_id=` | `planosCartaoRequisicao`, `planosCartaoResposta` | D | Todos os campos string. |
| 21 | GET | `/cbs/uf` | `cbsUfResposta`, `cbsUfErro` | C | |
| 22 | GET | `/cidade?uf=` | `cidadeRequisicao`, `cidadeResposta`, `cidadeErro` | C | UF normalizada para maiúsculas. |
| 23 | GET | `/motoboy/lista` | `motoboyListaResposta`, `motoboyListaErro` | A | |
| 24 | GET | `/cliente/documento?doc=&tipo=` | `clienteDocumentoRequisicao`, `clienteDocumentoResposta`, `clienteDocumentoErro` | B | Não encontrado → `data: {}`. `doc` sem máscara; 11 ou 14 dígitos. |
| 25 | GET | `/cliente/telefone?telefone=` | `clienteTelefoneRequisicao`, `clienteTelefoneResposta`, `clienteTelefoneErro` | A | Itens em camelCase; ≥10 dígitos. |
| 26 | POST | `/cliente/consultar` | `clienteConsultarRequisicao`, `clienteConsultarResposta`, `clienteConsultarErro` | B | Exige ao menos um filtro. `deconto_*` com a grafia do legado. Erro lido: `error`. |
| 27 | GET | `/cliente/contasbancarias?codigo_cliente=` | `clienteContasBancariasRequisicao`, `clienteContasBancariasResposta` | D | Sem contas → `[]`. |
| 28 | POST | `/cliente/contabancaria/delete` | `clienteContaBancariaDeleteRequisicao`, `…Resposta`, `…Erro` | C | Chave `STR_CODIGOCONTA` em maiúsculas. |
| 29 | POST | `/venda/cliente/atualizar` | `vendaClienteAtualizarRequisicao`, `…Resposta`, `…Erro` | B | Erro com `data: null`. |
| 30 | POST | `/venda/nova` | `vendaNovaRequisicao`, `vendaNovaResposta`, `vendaNovaErro` | A | HTTP 201. `n_codigooperador` opcional (o Delphi ignorava). |
| 31 | POST | `/venda/aberta` | `vendaAbertaRequisicao`, `vendaAbertaResposta`, `vendaAbertaErro` | C+E | Corpo `{ N_ControleCaixa }`. Sem venda → `venda.Success:false`, `Header.N_CodigoCupom: 0`, `totais: null` (decisoes 3). |
| 32 | POST | `/venda/item/add` | `vendaItemAddRequisicao`, `vendaItemAddResposta`, `vendaItemAddErro` | B' | Sem preço; `quantidade` default 1. |
| 33 | PUT | `/venda/item` | `vendaItemAtualizarRequisicao`, `…Resposta`, `…Erro` | B' | Quantidade TOTAL; estorno = `quantidade 0` + `estorno "S"`. `id_liberacao` opcional. |
| 34 | PUT | `/venda/desconto` | `vendaDescontoRequisicao`, `vendaDescontoResposta`, `vendaDescontoErro` | C' | `totais_recalculados` obrigatório. Erro em `erro`. `id_liberacao` opcional. |
| 35 | POST | `/venda/estornar` | `vendaEstornarRequisicao`, `vendaEstornarResposta`, `vendaEstornarErro` | B' | Motivo 15..300. `id_liberacao` opcional. |
| 36 | POST | `/venda/finalizar` | `vendaFinalizarRequisicao`, `vendaFinalizarResposta`, `vendaFinalizarErro` | C | **Nova** (decisoes 1). `status: "closed"`. |
| 37 | GET | `/venda/formapagto?n_controlecaixa=&n_codigocupom=` | `vendaFormaPagtoListarRequisicao`, `…Resposta`, `…Erro` | C | Um elemento por parcela; `delivery` lido e não tipado no legado. |
| 38 | POST | `/venda/formapagto/add` | `vendaFormaPagtoAddRequisicao`, `…Resposta`, `…Erro` | C | Blocos `base/parcelamento/banco/cheque/tef/delivery`; ausentes são completados com os defaults do legado. `TefPos` string. V2 opcional: `CupomEspecialCodigo/Descricao` (base), `Adquirente/Bandeira/CvDocNsu/OpcaoPagamento` (tef), `id_liberacao`. |
| 39 | POST | `/venda/formapagto/delete` | `vendaFormaPagtoDeleteRequisicao`, `…Resposta`, `…Erro` | C | `n_codigoareceber` "" só na forma 7. |
| 40 | POST | `/venda/formapagto/edit` | `vendaFormaPagtoEditRequisicao`, `…Resposta`, `…Erro` | C | Corpo PascalCase; `DataVencimento` ISO com fuso. |
| 41 | POST | `/venda/formapagto/prazo` | `vendaFormaPagtoPrazoRequisicao`, `…Resposta`, `…Erro` | C | `ativa_forma_cad` opcional. |
| 42 | POST | `/venda/formapagto/credito/verificar` | `vendaFormaPagtoCreditoVerificarRequisicao`, `…Resposta`, `…Erro` | C | `id_liberacao` opcional. |
| 43 | POST | `/venda/tef/ativar-pinpad` | `tefAtivarPinpadRequisicao`, `…Resposta`, `…Erro` | C | `codigo_terminal` + `CodigoLoja`. `pinpad_body` validado como JSON de `pinpadBody`. `aditum_token` é credencial. |
| 44 | POST | `/venda/tef/finalizar-transacao` | `tefFinalizarTransacaoRequisicao`, `…Resposta`, `…Erro` | C | Cria o pagamento TEF; idempotente por NSU (decisoes 7). `tef_tipo_transacao` ∈ `TIPOS_TRANSACAO_TEF`. |
| 45 | POST | `/venda/tef/cancelar-transacao` | `tefCancelarTransacaoRequisicao`, `…Resposta`, `…Erro` | C | Vocabulário com `_{n}X` (regex). `CodigoLoja` default 1. |
| 46 | POST | `/venda/tef/reimprimir-comprovante` | `tefReimprimirComprovanteRequisicao`, `…Resposta`, `…Erro` | C | Sucesso exige `reimpressao_ok`. |
| 47 | POST | `/tef/eventos` | `tefEventosRequisicao`, `tefEventosResposta`, `tefEventosErro` | C | **Nova** (decisoes 7). `tipo_evento` ∈ `TIPOS_EVENTO_TEF`; NSU obrigatório exceto `CARGA_TABELAS`/`DESATIVACAO`. Devolve `id_evento`. |
| 48 | POST | `/operador/ultimoacesso` | `operadorUltimoAcessoRequisicao`, `…Resposta`, `…Erro` | C | |
| 49 | POST | `/operador/pedirsenha` | `operadorPedirSenhaRequisicao`, `…Resposta`, `…Erro` | C | Operação 26 = liberação de crédito. |
| 50 | POST | `/operador/validarsenha` | `operadorValidarSenhaRequisicao`, `…Resposta`, `…Erro` | C | Aceita terminal 7 fixo. V2 opcional: `codigo_operacao`, `n_controlecaixa`, `n_codigocupom`, `id_liberacao` (etapa 2); resposta `data.id_liberacao` (decisoes 8). |
| 51 | POST | `/nfce/verificar` | `nfceVerificarRequisicao`, `…Resposta`, `…Erro` | B | `statusCode: 403` = certificado vencido. |
| 52 | POST | `/nfce/validar-ncm` | `nfceValidarNcmRequisicao`, `…Resposta`, `…Erro` | B | `data` vem sempre, inclusive no erro. |
| 53 | POST | `/nfce/validar-ncm-cadastro` | `nfceValidarNcmCadastroRequisicao`, `…Resposta`, `…Erro` | B | Campos extras `status`/`msg`; NCM normalizado para 8 dígitos. |
| 54 | POST | `/nfce/corrigir-ncm` | `nfceCorrigirNcmRequisicao`, `…Resposta`, `…Erro` | B | Erro lido: `erro || msgErro`. Desde a 0005 corrige só o item da venda; o aviso de corrigir no ERP vem em `msgErro` (decisoes.md item 12). |
| 55 | POST | `/nfce/emitir` | `nfceEmitirRequisicao`, `nfceEmitirResposta`, `nfceEmitirErro` | B | **`cod_terminal`**. `data.msg === MSG_NFCE_EMITIDA`. `icms_total_nota` string com vírgula. `"sem"` → `"nenhuma"`. Também finaliza a venda (decisoes 1). |
| 56 | POST | `/nfce/imprimir` | `nfceImprimirRequisicao`, `…Resposta`, `…Erro` | B | Erro lido: `msgErro || erro`. |
| 57 | POST | `/nfce/cancelar` | `nfceCancelarRequisicao`, `…Resposta`, `…Erro` | B | Justificativa 15..255. Erro lido: `msgErro || error`. |

## Agente TEF local (`https://localhost:4090/v2`) — 9

Chamado direto pelo navegador, com `Authorization: <aditum_token>` cru (sem "Bearer"). A API não implementa.

| Método | Rota | Esquemas | Observações |
|---|---|---|---|
| GET | `/status` | `agenteTefStatusResposta` | `status` "Initialized"/"Ok" = inicializado. |
| POST | `/pinpad/init` | `agenteTefPinpadInitRequisicao` (= `pinpadBody`), `agenteTefPinpadInitResposta` | `errors` pode ser `string[]` ou objetos. |
| POST | `/charge/authorization` | `agenteTefAutorizacaoRequisicao`, `agenteTefAutorizacaoResposta` | `amount` em centavos inteiros; polling 1 s × 120. |
| GET | `/charge/confirmation/:nsu` | `agenteTefNsuParams`, `agenteTefConfirmacaoResposta` | NSU sem padding. |
| GET | `/charge/cancelation/by-id/:nsu` | `agenteTefNsuParams`, `agenteTefCancelamentoResposta` | Erro `code -1950` = já cancelada (sucesso). |
| GET | `/charge/by-nsu/:nsu` | `agenteTefNsuParams`, `agenteTefBuscaPorNsuResposta` | Transação crua; sucesso ⇔ `nsu` presente. NSU com 9 dígitos. |
| GET | `/charge/pending?currentPage=&pageSize=` | `agenteTefPendentesRequisicao`, `agenteTefPendentesResposta` | Default página 1, 5 itens. |
| GET | `/charge/reversal/by-nsu/:nsu` | `agenteTefNsuParams`, `agenteTefDesfazimentoResposta` | Mesmo formato do cancelamento. |
| GET | `/pinpad/deactivation` | `agenteTefDesativacaoResposta` | Corpo `null`; sucesso = `response.ok`. |

## Divergências entre o inventário e o código legado

Encontradas ao conferir o inventário com o `easyPDVvelho`. Os contratos seguem o código.

1. **`/venda/formapagto/add` — `DataVencimento` default.** O exemplo do inventário (§7.2) mostra uma data, mas o construtor do `delphiApi.ts:1081` usa `""` quando não informada. O contrato aceita `""` (e também em `DataEntradaISO`).
2. **`/venda/formapagto/add` — origem do `tef.TefPos` nas "outras formas".** O inventário diz "`tef.TefPos = tef_pos` da forma", como se viesse de `/formapagto/pdv`. Na verdade `tef_pos` é fixo na UI (`CheckoutScreen.tsx:246` = 1 para POS, `:256` = 0 para TEF) e enviado em `:1176`; a resposta de `/formapagto/pdv` (`useFormasPagamento.ts:4-12`) não tem esse campo. Para as demais formas o valor é `undefined` e vira `""`.
3. **`/cliente/consultar` — `complemento`.** Está tipado no `delphiApi.ts` (`clientes[].complemento`), mas não aparece na lista de campos lidos do inventário. O contrato o inclui como opcional.
4. **`/cliente/consultar` — tipo de `credito`.** O inventário não diz o tipo; `CustomerSearchDialog.tsx:36` o tipa como `string` e só o exibe. O contrato aceita `string | number`.
5. **`/operador/validarsenha` — `etapa`.** O inventário escreve `etapa: 1|2`; no `delphiApi.ts` o campo é opcional (`etapa?: number`), embora o diálogo sempre o mande. O contrato usa default 1.
6. **`/operador/ultimoacesso` e `/pedirsenha` — `ativaduplliberacao`.** Opcional no tipo do `delphiApi.ts`, sem marcação no inventário. Opcional no contrato.
7. **`/cliente/telefone` — família.** O inventário a coloca na família A, mas o erro pode trazer `statuscode`/`msgerro` (família C) além de `erro` (`useClienteByTelefone.ts:15-21`). O contrato de erro aceita os três.
8. **`/venda/formapagto/edit` — `CodContaBancaria`.** Vem de `payment.n_codigocontabanco` (`CheckoutScreen.tsx:1416`), que pode faltar. O contrato aceita ausente ou `null`.

## Decisões de modelagem que a API e o web precisam conhecer

- **`/venda/aberta`**: `venda` é uma união discriminada por `Success`. Sem venda o formato é fixo: `Header: { N_CodigoCupom: 0 }`, `Itens: []`.
- **`/venda/formapagto/add`**: depois do parse os seis blocos estão sempre presentes, com os mesmos defaults do legado (`ManterMesmoDiaMes: true`, `StatusConta: "BROWSE"`, etc.). O web novo pode mandar só `base` e o que mudou.
- **`id_liberacao`** entra como string ou inteiro e sai sempre string.
- **`/tef/eventos`** (desenho da V2, sem precedente no legado): `{ tipo_evento, origem ("ADMINISTRATIVO" | "CHECKOUT", default ADMINISTRATIVO), sucesso, tef_nsu?, valor?, mensagem?, codigo_terminal?, CodigoLoja?, N_ControleCaixa?, N_CodigoCupom?, tef_payload? }` → `{ success, statuscode, msgerro, id_evento }`.
- **`/venda/finalizar`** (desenho da V2): resposta família C com `status: "closed"` e, opcionalmente, `total_liquido`, `total_pago`, `troco`.
