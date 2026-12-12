# Fluxos ponta a ponta do PDV legado

> Sequência de chamadas HTTP por fluxo. Rotas relativas a `/api` (detalhes em [`rotas.md`](./rotas.md));
> chamadas `v2/*` são do agente TEF local ([`tef-local.md`](./tef-local.md)).
> Arquivos relativos a `easyPDVvelho/src/`.

## 0. Pollings de fundo (enquanto a tela principal está aberta)
| Intervalo | Chamada | Origem |
|---|---|---|
| 15 s | `GET /status` | `hooks/useServerStatus.ts` (Header, ServerStatusAlert) |
| 30 s | `GET /caixa/status` (+ `GET /caixa/abertura` se o `n_controlecaixa` mudou) | `hooks/useCaixaStatus.ts` |
| 60 s | `GET /comandas/pdv` | `hooks/useComandasPDV.ts` |
| cache 5 min | `GET /produtos/pdv`, `POST /formapagto/pdv`, `GET /adquirentecartao`, `/bancos`, `/contas_bancarias`… | hooks React Query |
| cache 1 h | `GET /loja/pdv`, `GET /cbs/uf` | `useLojaInfo`, `useEstadosBrasileiros` |

## 1. Login
1. `/login` etapa 1: operador digita o código → `GET /auth/usuario/:codigo` (`pages/Login.tsx:56`) → mostra nome e foto.
2. Etapa 2: senha → `POST /auth/login {codigoOperador, senha}` (`:100`) → `token` → localStorage (`authToken`, `codigoOperador`, `nomeOperador`) → `navigate("/")`.
3. Erros: o JSON de erro volta como "sucesso de rede" com `success:false` → nada é exibido; senha errada (HTTP 401) dispara logout global + reload em `/login`.
4. Logout: rota SPA `/encerrar` limpa o localStorage (sem chamada ao backend).
5. Guarda: `ProtectedRoute` só checa a presença de token/código/nome no localStorage (`hooks/useAuth.ts`); validade real só aparece no primeiro 401.

## 2. Abrir caixa
1. `Index` monta → `GET /caixa/status`. `aberto:false` → `CaixaFechado` (só sidebar + botão).
2. "Abrir Caixa" → `AbrirCaixaDialog` → `GET /caixa/abertura` (terminal, data/hora do servidor, próximo controle, saldo anterior).
3. Operador digita o suprimento inicial (centavos) → `POST /caixa/abertura {codigoOperador, suprimentoInicial}`.
4. Sucesso → `setCaixaData({n_controlecaixa, terminal, dataAbertura})` + `tefAtivo=false` → invalida `caixa-status` → `GET /caixa/status` → tela de venda.
5. Regra do servidor: caixa "aberto" = aberto **hoje** para o terminal, sem fechamento.
- Não existem no front: fechamento, sangria, suprimento avulso.

## 3. Recuperação de venda em andamento (ao abrir/refresh)
1. Com o caixa aberto → `POST /venda/aberta {N_ControleCaixa}` (`pages/Index.tsx:193`).
2. `venda.Success && Header.N_CodigoCupom > 0` → `abrirVenda(...)` (localStorage `vendaAberta`), cliente, itens (ordenados por `n_itemproduto` desc) e totais.
3. Senão → `fecharVenda()` + reset do estado.
4. `GET /venda/formapagto` (`Index.tsx:140`) → flag `hasPayments` (bloqueia troca de cliente).

## 4. Nova venda e itens
1. Venda aberta de duas formas:
   - Menu "Nova Venda" (`components/AppSidebar.tsx:117`), habilitado só com caixa aberto e sem venda → `POST /venda/nova {n_controlecaixa, n_codigooperador}`.
   - **Automática** ao clicar no 1º produto sem venda (`Index.tsx:355`).
   - Resposta → `vendaAberta = {n_codigocupom, n_controlecaixa, d_data, cliente 9-9999 CONSUMIDOR, vendedor}`.
2. Quantidade: campo/teclado (`QuantityKeypad`) ou mini-calculadora `N*M` + Enter na busca.
3. Clique no produto (grade `GET /produtos/pdv`) → entra numa **fila** processada um a um (`Index.tsx:305-326`):
   - produto ainda não está no carrinho (ou só estornado) → `POST /venda/item/add {n_controlecaixa, n_codigocupom, n_codigoproduto, quantidade}`;
   - produto já está ativo no carrinho → `PUT /venda/item {..., n_itemproduto, quantidade: atual+qty, preco:0, estorno:"N"}`.
   - Cada resposta traz `item` + `totais` → atualiza carrinho e totais.
4. Alterar quantidade no carrinho → `PUT /venda/item` com a nova quantidade total (≤0 vira estorno).
5. Remover item → `PUT /venda/item {quantidade:0, preco:0, estorno:"S"}` → item fica riscado (`estornado`).
6. Desconto/acréscimo geral (F7, `DiscountDialog`) → `PUT /venda/desconto {tipo_operacao DESCONTO|ACRESCIMO, tipo_desconto %|R$, n_desc_acre_porc_geral|n_desc_acre_dinh_geral}` → `totais_recalculados` + `itens` rateados.
7. Trocar cliente (F9, `CustomerSearchDialog`) → `POST /cliente/consultar` → `POST /venda/cliente/atualizar {codigo_cliente}`. Bloqueado (no front) se já há pagamentos.
8. Balança ("Capturar Peso") → `GET /balanca/peso` (só toast; não vira quantidade).
9. Comandas: só listagem (`GET /comandas/pdv`); não há importação para a venda.

## 5. Checkout (F3 no carrinho) — pagamentos
Ao abrir: `POST /formapagto/pdv` (lista, favoritos/escondidos) + `GET /venda/formapagto` (pagamentos já lançados) + `GET /loja/pdv`.
`remaining = total_liquido − Σ pagamentos`; a venda pode ser finalizada com `Σ ≥ total − 0,01`.

### 5.1 Dinheiro (código 1, F1)
- Modal de valor (centavos; troco permitido se `permitir_troco="S"`) ou botão "R" (valor = restante) → `POST /venda/formapagto/add` (base, `Parcelas:1`, `PrazoDias:0`, `DataVencimento:hoje`).
- Troco: o valor lançado pode passar do restante; o painel mostra "Troco".

### 5.2 Cartão POS (601, maquininha manual)
1. `CartaoPOSDialog` (wizard de 6 passos): valor → tipo POS/TEF + adquirente (`GET /adquirentecartao`, pré-seleciona o padrão) → bandeira (`GET /operadoracartao?str_id=`) → opção débito/crédito/parcelado loja/parcelado ADM, habilitada pelo plano (`GET /planocartao?n_codigoopcartao=&str_id=`) → parcelas → CV/DOC/NSU (opcional) + autorização (obrigatória).
2. `POST /venda/formapagto/add` com `N_Cod_FormaPagto:601`, `Parcelas`, `tef{FoiInformado, TefPos "1"|"0", Autorizacao, NSU, IDAdquirente, CodigoDCP, CodigoOpCartao}` → recarrega a lista.

### 5.3 Cartão TEF (602, pinpad)
1. `CartaoTEFDialog` abre → `POST /venda/tef/ativar-pinpad {codigo_terminal, CodigoLoja}` → `aditum_token`, `pinpad_body`.
2. `GET v2/status` → (se preciso) `POST v2/pinpad/init`.
3. Valor e opção 1..4 (+ parcelas) → `POST v2/charge/authorization` (polling 1 s, até 2 min) → aprovado → `GET v2/charge/confirmation/{nsu}`.
4. `POST /venda/tef/finalizar-transacao {..., tef_payload}` → o servidor grava o pagamento (inferido) → `GET /venda/formapagto`.
5. Recusa: mensagem de erro, o diálogo continua aberto. Falha no passo 4: só toast, e a transação já confirmada fica sem pagamento (ver `tef-local.md` §11).

### 5.4 Prazo / crediário / boleto / PIX / demais (ParcelamentoDialog)
1. Cliente obrigatório se `ativa_cliente_venda="S"` e o cliente for `9-9999` → abre a busca de cliente.
2. `POST /venda/formapagto/prazo {n_cod_forma_pagto, str_codigocliente, ...}` → `{prazo, qtde_parcelas, data_hoje, ativa_forma_cad}` (em erro: prazo 28, 1 parcela).
3. Wizard: Valor → Entrada (opcional, com prazo da entrada; base das parcelas = data da entrada se marcado) → Parcelas (quantidade, prazo ↔ 1º vencimento, "manter mesmo dia do mês" só com prazo 30, conta bancária `GET /contas_bancarias` obrigatória na forma 4).
4. Confirmar → `POST /venda/formapagto/credito/verificar` (ver 5.5).
5. `POST /venda/formapagto/add` com o bloco `parcelamento` (`FoiInformado:true`); o servidor gera as parcelas.
- PIX entra aqui: **não há QR/PIX dinâmico**. `CodPixE2E` existe na leitura, mas não é usado.

### 5.5 Crédito do cliente e senha de liberação
1. `POST /venda/formapagto/credito/verificar` →
   - `autorizado && !precisa_confirmacao` → segue;
   - `!autorizado && !precisa_confirmacao` → "Crédito não autorizado" (fim);
   - `precisa_confirmacao` → alerta "Restrição de Crédito" com `mensagens_detalhe` → "Liberar mediante senha":
2. `POST /operador/ultimoacesso {codigo_terminal, entrada_sistema:false}` → se `precisa_senha` → `SenhaLiberacaoDialog` (senha do próprio operador) → `POST /operador/validarsenha`.
3. `POST /operador/pedirsenha {codigo_operacao:26, observacao_senha:"Liberação de Crédito", codigo_terminal, leitor_biometrico_terminal:"N"}` → se `precisa_senha` → `SenhaLiberacaoDialog` (supervisor, lista `operadores`).
4. `POST /operador/validarsenha {codigo_operador_digitado, senha_digitada, codigo_nivel_acesso, etapa:1}`. Com dupla liberação (`ativaduplliberacao="S"`), a etapa 2 exige outro operador e repete `validarsenha {etapa:2}`.
5. Autorizado → `POST /venda/formapagto/add` (**sem** prova da liberação; o servidor não reverifica — lacuna do legado).

### 5.6 Cheque (2) e cheque de terceiro (3)
- No passo 3 do Parcelamento: `GET /cliente/contasbancarias?codigo_cliente=` (forma 2 = cliente da venda; forma 3 = dono escolhido por `POST /cliente/consultar`).
  - 0 contas → digitação (`StatusConta INSERT`); 1 → auto-preenche (`BROWSE`; editar → `UPDATE`); mais de 1 → `SelecionarContaBancariaDialog` (pode excluir: `POST /cliente/contabancaria/delete {STR_CODIGOCONTA}`).
- Banco por `GET /bancos`; dígitos C1/C2/C3 e dígito da agência calculados no front.
- `POST /venda/formapagto/add` com `banco{CodigoConta, CodigoBanco, Agencia, Digito}` + `cheque{C1, Conta, C2, Comp, NumeroCheque, C3, StatusConta, ClienteDonoCH}`.

### 5.7 Cupom especial (7)
1. `CupomEspecialDialog`: valor (troco bloqueado se `permitir_troco="N"`) → escolhe a forma fiscal de `GET /nfce/formapagto` (`str_codigo_formapgto`, `str_formapgto`).
2. `POST /venda/formapagto/add {N_Cod_FormaPagto:7, base.FormaPagtoCupomEspecial: parseInt(str_codigo_formapgto)}`.
- Semântica (inferida): pagamento interno que na NFC-e sai como outro `tPag`. `fp_cupom_especial` em `/nfce/emitir` vai sempre 0.

### 5.8 Delivery (103 / 17)
1. `DeliveryDialog`, passos:
   1. Valor.
   2. Telefone → `GET /cliente/telefone?telefone=` (0 clientes = inserir; 1 = preenche; mais de 1 = escolher).
   3. Endereço, com UF `GET /cbs/uf`, cidade `GET /cidade?uf=` e defaults de `/loja/pdv`. Modos inserir / editar / inserir outro endereço.
   4. Entrega: taxa; forma de pagamento fixa (Dinheiro, Crédito, Débito, PIX); valor pago e troco só no dinheiro; motoboy de `GET /motoboy/lista`.
   5. Observação.
2. `POST /venda/formapagto/add` com o bloco `delivery{FoiInformado:true, StatusCliente INSERT|EDIT|BROWSE, ...}`. O servidor cria ou edita o cliente/endereço, troca o cliente da venda e soma a taxa ao total.
3. `GET /venda/formapagto` + `POST /venda/aberta` → atualiza o cliente da venda e os totais (frete).

### 5.9 Editar e excluir pagamento
- Editar (lápis; não existe para dinheiro): `EditPaymentDialog` (valor, prazo ↔ vencimento, nº documento) → `POST /venda/formapagto/edit` (data em ISO completo) → recarrega a lista.
- Excluir (lixeira por grupo):
  - pagamento comum → `POST /venda/formapagto/delete`;
  - cartão com NSU + `TefVinculado` → `CancelarTEFDialog`: `ativar-pinpad` → `v2/status`/`init` → `GET v2/charge/cancelation/by-id/{nsu}` → `POST /venda/tef/cancelar-transacao` → `POST /venda/formapagto/delete`;
  - delivery → depois relê `POST /venda/aberta`.

## 6. NFC-e
Botão "Emite NFC-e" (só com a venda quitada e ao menos 1 pagamento):
1. `POST /nfce/verificar {n_controlecaixa, n_codigocupom, codigo_loja, codigo_terminal}`:
   - `statusCode 403` → certificado vencido (fim);
   - `ja_emitida` → `NFCeJaEmitidaDialog`: imprimir (`POST /nfce/imprimir`, `completa`), cancelar (justificativa de 15 a 255 caracteres → `POST /nfce/cancelar`), e-mail (não implementado);
   - senão guarda `alerta_certificado`.
2. `POST /nfce/validar-ncm` → `tem_pendencias` → `ValidarNCMDialog`:
   - ao digitar cada NCM: `POST /nfce/validar-ncm-cadastro {ncm}`;
   - "Corrigir todos": `POST /nfce/corrigir-ncm {itens[]}`;
   - "Prosseguir sem corrigir" continua.
3. `EmitirNFCeDialog`: CPF/CNPJ (ao completar dispara `GET /cliente/documento?doc=&tipo=`), e-mail, endereço de entrega (UF/cidade), tipo de impressão (F2 completa, F3 resumida, F4 email, F6 sem → "nenhuma").
4. `POST /nfce/emitir {n_controlecaixa, n_codigocupom, cod_terminal, codigo_loja, tipo_impressao, fp_cupom_especial:0, ...opcionais}` (timeout de 60 s no front).
   - `data.msg === "NFC-e emitida com sucesso."` e `tipo_impressao === "nenhuma"` → `NFCeSuccessDialog` → "Imprimir" → `POST /nfce/imprimir`;
   - caso contrário → toast com `data.msg`.

## 7. Fechamento da venda
- "Confirmar Venda" no Checkout → `onConfirm` → `Index.handleConfirmSale` (`pages/Index.tsx:837-857`): limpa carrinho, totais e checkout **localmente**. **Não chama o backend e não limpa `vendaAberta`.**
- Hipótese (inferida): no legado a venda é encerrada no servidor durante `/nfce/emitir`. A V2 precisa de uma rota explícita de finalização com validação de quitação, troco, baixa de estoque e geração do a receber.

## 8. Cancelamento (estorno) da venda
1. Menu "Cancelar Venda" (só com venda aberta) → `CancelarVendaModal` → `POST /venda/aberta` (mostra o total).
2. Motivo (15 a 300 caracteres) → `POST /venda/estornar {n_controlecaixa, n_codigocupom, n_codigooperador, n_codigooperador_liberacao (= o mesmo operador), motivo_cancelamento}`.
3. Sucesso → `fecharVenda()` + reset da tela.
- Não há senha de liberação, cancelamento automático de TEF nem de NFC-e. A V2 deve bloquear ou orquestrar esses casos.

## 9. Administrativo TEF (menu lateral)
Ao abrir, roda `ativar-pinpad` → `v2/status` → `init`, e o menu oferece:
- **Reimpressão:** NSU → `GET v2/charge/by-nsu/{nsu9}` → `POST /venda/tef/reimprimir-comprovante`.
- **Cancelamento:** NSU → `GET v2/charge/cancelation/by-id/{nsu9}` (polling) → reimprime. **Não grava no backend.**
- **Carga de tabelas:** `ativar-pinpad` + `v2/pinpad/init` forçado.
- **Desativação:** `GET v2/pinpad/deactivation` → `tefAtivo=false`.
- **Pendentes:** `GET v2/charge/pending?currentPage=1&pageSize=5`, com as ações confirmar (`v2/charge/confirmation/{nsu}`), desfazer (`v2/charge/reversal/by-nsu/{nsu}`), ver comprovante e reimprimir (backend).

## 10. Preferências de formas de pagamento (modo edição no Checkout)
- Favoritar ou esconder → `POST /preferencias/formapagto {codigoFormaPagto, codigoTerminal:0, codigoOperador:0, favorito, escondido, ordem}` → invalida `POST /formapagto/pdv`.
- Restaurar → `POST /preferencias/formapagto/restaurar-padrao`.

## 11. Fluxos com menu e sem implementação (rotas SPA inexistentes)
Suprimento, Sangria, Fechamento de Caixa, Tabela de Preços, Lançar Vendedor, Consultar Vendas, Comandas, Controle de Delivery, NFe/NFC-e emitidas, Configurações, Suporte, Abrir Gaveta (`components/AppSidebar.tsx:41-70`). NF-e e "Impressões" no Checkout só mostram toast "em desenvolvimento".
