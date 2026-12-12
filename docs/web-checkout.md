# Web: Checkout, pagamentos e NFC-e (WEB-2)

Porta do `CheckoutScreen.tsx` legado e dos seus diálogos, quebrada conforme `inventario/telas.md` §3.1 a §3.4. Leia junto com `web-integracao.md` (regras e donos) e `decisoes.md`.

## Estrutura (`apps/web/src/modules/`)

| Módulo | Conteúdo |
|---|---|
| `checkout` | `CheckoutScreen` (casca, contrato público `{ onVoltar, onVendaConcluida, onBuscarCliente? }`), `PainelFormasPagamento`, `PainelResumoVenda`, `ListaPagamentos`, `RodapeCheckout`, `DialogosCheckout`. Hooks: `use-checkout-pagamentos` (venda + pagamentos + resumo + evento `online`), `use-roteador-forma-pagamento`, `use-adicionar-pagamento`, `use-remover-editar-pagamento`, `use-fechar-venda`, `use-fluxo-nfce`, `use-atalhos-checkout`. `api/checkout-api` (`/venda/aberta`, `/venda/finalizar`). `lib/montar-pagamento` (corpo do `/venda/formapagto/add`). |
| `pagamentos` | `api` (`/formapagto/pdv`, `/preferencias/*`, `/venda/formapagto` listar/add/delete/edit/prazo) e `tipos` (blocos do add). `lib/centavos` (troco, restante, digitação), `lib/datas` (Brasília, prazo ↔ vencimento), `lib/formas` (códigos, roteamento, classificação), `lib/mapear-pagamento` (resposta → `Pagamento`, agrupamento por `ItemParcela`). Componentes: `PaymentCardRenderer`, `CartaoPagamento`, `AddPaymentModal`, `EditPaymentDialog`, `PainelValor`/`ResumoValor`. Hooks: `use-formas-pagamento` (lista + preferências), `use-valor-centavos` (teclado de centavos, compartilhado por todos os diálogos de valor). |
| `parcelamento` | `ParcelamentoDialog` (Valor → Entrada → Parcelas, conta da empresa, cheque, crédito + `SenhaLiberacaoDialog`), `SelecionarContaBancariaDialog`, passos, `ChequeForm`, `AlertaRestricaoCredito`. `lib/cheque-digitos`, `lib/prazo-datas`, `lib/cheque`, `lib/montar-confirmacao`. |
| `cartao-pos` | `CartaoPOSDialog` (Valor → Adquirente → Bandeira → Opção → Parcelas → CV/DOC + autorização), catálogo `/adquirentecartao`, `/operadoracartao`, `/planocartao`; `lib/opcoes`, `lib/wizard`. |
| `delivery` | `DeliveryDialog` (Valor → Telefone → Cliente → Endereço → Entrega → Observação), `UfCidadeSelect` (também usado pela NFC-e), `/cbs/uf`, `/cidade`, `/motoboy/lista`, `/cliente/telefone`; `lib/delivery`. |
| `nfce` | `EmitirNFCeDialog`, `ValidarNCMDialog`, `NFCeJaEmitidaDialog`, `NFCeSuccessDialog`; `api/nfce-api` (verificar, validar-ncm, validar-ncm-cadastro, corrigir-ncm, emitir, imprimir, cancelar, `/cliente/documento`); `lib/documento`, `lib/formulario`, `lib/ncm`. |
| `cupom-especial` | `CupomEspecialDialog` (valor → forma fiscal de `/nfce/formapagto`). |

Contratos internos (Checkout → diálogo): cada diálogo devolve só os **blocos** do `/venda/formapagto/add` (`delivery`, `tef`, `parcelamento`/`banco`/`cheque`, campos do cupom na `base`). O Checkout completa a `base`, valida o troco, grava por um caminho só (`useAdicionarPagamento`), recarrega e fecha o diálogo. Os diálogos não fecham sozinhos ao confirmar.

Consumidos (não implementados aqui): `SenhaLiberacaoDialog` e `BuscaClienteDialog` (WEB-1), `CartaoTEFDialog` e `CancelarTEFDialog` (WEB-3).

## Fluxos

- **Abertura:** `POST /venda/aberta` (total líquido e cliente), `GET /venda/formapagto` (pagamentos) e `POST /formapagto/pdv` (formas, cache 5 min). Contas em centavos: `restante = total − Σ pagos`; quitado quando `pago ≥ total`.
- **Roteamento por código** (como o legado): 1 → valor (`AddPaymentModal`); 7 → cupom especial; 103/17 → delivery; 601 → POS; 602 → TEF (WEB-3); demais → `/venda/formapagto/prazo` + parcelamento (inclui PIX 104, cheque 2/3, conta 4). Forma com `ativa_cliente_venda = "S"` e consumidor final: aviso e abre a busca de cliente (`onBuscarCliente`). Botão **R** = pagar o restante (no dinheiro grava direto).
- **Delivery:** depois de gravar, relê `/venda/aberta` (o frete muda o total e o servidor troca o cliente) e atualiza o cliente do `useVenda()`. Excluir um delivery também relê o total.
- **Excluir:** pagamento comum → `/venda/formapagto/delete`; cartão com NSU + `TefVinculado` → `CancelarTEFDialog` e, no `onCancelado`, só recarrega (a API já tirou o pagamento ao gravar o cancelamento). Num lançamento parcelado a lixeira fica no grupo (apaga o lançamento).
- **Editar** (não existe para dinheiro): valor, prazo ↔ vencimento e documento → `/venda/formapagto/edit` com `DataVencimento` `YYYY-MM-DDT00:00:00-03:00`. Forma a prazo editada para cima do limite de crédito: a API responde 403 (liberação 26), o checkout pede a senha (`usePedirLiberacao`) e reenvia com `id_liberacao`.
- **Fechamento** (`decisoes.md` item 1): "Confirmar venda" (ou "Emite NFC-e") → `POST /venda/finalizar` → `/nfce/verificar` (403 = certificado vencido; `ja_emitida` → imprimir/cancelar) → `/nfce/validar-ncm` (pendências → `ValidarNCMDialog`) → `EmitirNFCeDialog` → `/nfce/emitir` (o BFF espera 90 s) → `"NFC-e emitida com sucesso."` + `nenhuma` abre o `NFCeSuccessDialog` (Imprimir); senão toast → `onVendaConcluida`. Fechar um diálogo da NFC-e (Esc/X) volta ao Checkout com a venda já finalizada: os pagamentos ficam travados, "Voltar" desabilita e aparecem "Emitir NFC-e" (repetir) e "Concluir sem NFC-e".
- **Preferências** (engrenagem): favoritar/esconder → `/preferencias/formapagto`; "Padrão" → `/restaurar-padrao`. A fonte é só a API (o legado mantinha cópia no localStorage).

## Atalhos

| Onde | Tecla | Ação |
|---|---|---|
| Checkout (sem diálogo aberto) | F1 / F2 / F3 / F4 | Dinheiro / Cartão POS / Cartão TEF / PIX |
| | Enter | Confirmar venda (quando quitado; num botão focado vale o clique) |
| | Esc | Voltar para a venda (bloqueado depois de finalizar) |
| Diálogos de valor | 0–9, Backspace, Delete, Enter, Esc | Digita centavos (a 1ª tecla substitui o valor pré-preenchido), apaga, limpa, confirma, fecha |
| Wizards (POS, Delivery, Parcelamento) | Enter / Esc / setas | Avança / volta um passo (fecha só no primeiro) / navega nas listas |
| Editar pagamento | Enter ou ↓ / ↑ | Próximo / anterior campo |
| Emitir NFC-e | F2 / F3 / F4 / F6 / Enter | Emite completa / resumida / e-mail / sem impressão / completa |
| Cupom especial | setas, Enter (2× confirma), Backspace, Home/End | Escolhe a forma fiscal |
| NFC-e emitida | Enter | Imprimir |

Toque: todos os valores têm `TecladoNumerico` com "00"; CPF/CNPJ e telefone também.

## Desvios do legado

Correções pedidas (`decisoes.md` item 6), com comentário no código:
1. **Data de Brasília:** vencimentos, entrada e "hoje" em `America/Sao_Paulo` (`pagamentos/lib/datas.ts`, `parcelamento/lib/prazo-datas.ts`); o legado usava `toISOString()` (UTC) e virava o dia depois das 21 h.
2. **`ManterMesmoDiaMes` real:** vai o valor escolhido (só pode ser `true` com prazo 30); o legado mandava sempre `true`. A opção aparece em todas as formas de parcelamento.
3. **Cupom especial:** `CupomEspecialCodigo` e `CupomEspecialDescricao` chegam à API (o `delphiApi` descartava).
4. **Cartão POS:** o bloco `tef` leva também `Adquirente`, `Bandeira`, `CvDocNsu` e `OpcaoPagamento`.
5. **F2 abre o POS** (no legado não abria nada).
6. **Terminal da sessão** em `/nfce/*` (`cod_terminal`/`codigo_terminal`), em vez do caixa salvo no navegador.

Outras diferenças:
- **Fechamento real:** "Confirmar venda" chama `/venda/finalizar` antes da NFC-e; o legado só limpava a tela. "Emite NFC-e" faz o mesmo caminho. Novo botão "Concluir sem NFC-e".
- **Liberação de crédito:** o `id_liberacao` do `SenhaLiberacaoDialog` é mandado no reverificar crédito e no `/venda/formapagto/add` (`decisoes.md` item 8).
- **Reimpressão após emitir "sem impressão":** imprime a completa (o legado reimprimia com o tipo `nenhuma`).
- **F4 (PIX)** segue o roteamento por código (parcelamento), igual ao clique; no legado o F4 abria o diálogo de valor simples e o clique abria o parcelamento. O "R" também roteia por código (no legado o "R" de cupom/delivery caía no parcelamento).
- **Dinheiro em centavos** em todas as contas (o legado somava floats com tolerância de 0,01).
- **Esc nos wizards** volta um passo e só fecha no primeiro (o legado fechava e perdia o preenchido).
- **Selects nativos** (UF, cidade, motoboy, banco, conta) para operar pelo teclado; o kit não tem Checkbox, então o "incluir endereço"/"mesmo dia do mês" usam checkbox nativo.
- **Delivery:** valor pago/troco só vão quando a forma na entrega é dinheiro; defaults de UF/cidade da loja num lugar só (antes repetido 4×).
- **Cartão POS:** sem o seletor POS/TEF no passo 2 (`TefPos "1"` fixo; o TEF tem diálogo próprio); autorização obrigatória também na validação final.
- **Parcelamento:** validação dos obrigatórios do cheque numa função só; agência sempre completada com zeros antes de calcular D/C1; excluir conta de cheque atualiza a lista local.
- **NFC-e:** e-mail exigido no tipo "e-mail"; o campo "Informações adicionais" e o F9 (não enviados/implementados no legado) saíram; justificativa do cancelamento com contador e sem espaços nas pontas; datas da nota no fuso de Brasília.
- **Toasts só `sonner`; visual Navy Trust** (tokens e primitivos), sem as cores cruas do legado.

## Testes

`npx vitest run src/modules/{checkout,pagamentos,parcelamento,cartao-pos,delivery,nfce,cupom-especial}` — `apiClient` mockado. Cobrem as funções puras (centavos, datas, formas, mapeamento/agrupamento, montagem do add, dígitos do cheque, prazos, bloco delivery, opções do POS, documento/NCM/justificativa) e os fluxos: dinheiro com troco, "R" no dinheiro, prazo 3x com entrada e liberação, POS pelo F2, TEF pelo F3, cupom especial, delivery (relê venda e cliente), cliente obrigatório, editar, excluir (comum e TEF), finalizar + emitir NFC-e + imprimir, NCM pendente + concluir sem nota, finalizar recusado e certificado vencido.
