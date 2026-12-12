# Telas e diálogos do PDV legado

> Arquivos em `easyPDVvelho/src/`. As colunas "Rotas" e "Hooks" mostram as dependências HTTP (detalhes em [`rotas.md`](./rotas.md)).
> 🔶 marca arquivos grandes, com proposta de quebra na §3.

## 1. Páginas (React Router — `App.tsx`)
| Rota SPA | Arquivo | Linhas | O que faz | Rotas / hooks |
|---|---|---|---|---|
| `/login` | `pages/Login.tsx` | 294 | Login em 2 etapas: código do operador, depois senha, com teclado numérico virtual | `GET /auth/usuario/:codigo`, `POST /auth/login`; `AuthContext.setAuthData` |
| `/encerrar` | `pages/Logout.tsx` | 21 | Limpa o localStorage e manda para `/login` | — |
| `/` | 🔶 `pages/Index.tsx` | 1208 | Tela principal do PDV: header, sidebar, cliente, busca/quantidade, grade de produtos, comandas, carrinho; alterna para o Checkout; recupera venda aberta | `useLojaInfo`, `useProdutosPDV`, `useComandasPDV`, `useCaixaStatus`, `VendaContext`; `POST /venda/aberta`, `GET /venda/formapagto`, `POST /venda/nova`, `POST /venda/item/add`, `PUT /venda/item`, `PUT /venda/desconto`, `GET /balanca/peso`, `POST /venda/cliente/atualizar` |
| `*` | `pages/NotFound.tsx` | 24 | 404 | — |

Contextos: `contexts/AuthContext.tsx` (token, operador; localStorage) e `contexts/VendaContext.tsx` (`vendaAberta`; `POST /venda/aberta`). Guarda: `components/ProtectedRoute.tsx` + `hooks/useAuth.ts`.

## 2. Componentes e diálogos
| Componente | Linhas | Aberto por | O que faz | Rotas / hooks |
|---|---|---|---|---|
| `Header.tsx` | 157 | Index | Razão social, CNPJ, terminal, nº da venda, nº do caixa, operador, relógio, status do servidor | `useServerStatus` (`GET /status`), `AuthContext`, `VendaContext` |
| `ServerStatusAlert.tsx` | 40 | Index | Faixa "servidor offline" com botão de nova tentativa | `GET /status` |
| `AppSidebar.tsx` | 331 | Index | Menu Caixa / Vendas / TEF / Fiscal / Sistema; "Nova Venda" e "Cancelar Venda" funcionais; abre o TEF Admin | `POST /venda/nova` |
| `CaixaFechado.tsx` | 55 | Index (caixa fechado) | Cartão "Caixa fechado" + botão | — |
| `AbrirCaixaDialog.tsx` | 292 | CaixaFechado | Mostra terminal, data, próximo controle e saldo anterior; teclado de suprimento | `GET /caixa/abertura`, `POST /caixa/abertura` |
| `CustomerSelector.tsx` | 73 | Index | Mostra "código - nome" do cliente; botão F9 | — |
| `CustomerSearchDialog.tsx` | 777 | Index (F9), Parcelamento (dono do cheque) | Busca de cliente por 8 filtros exclusivos; lista com status de crédito; navegação por teclado | `POST /cliente/consultar` |
| `SearchBar.tsx` | 187 | Index | Campo de busca (mantém o foco), quantidade, busca de comanda, mini-calculadora `N*M`. **Não filtra produtos.** | — |
| `QuantityKeypad.tsx` | 175 | Index | Teclado para quantidade e nº de comanda | — |
| `ProductGrid.tsx` | 59 | Index | Grade de produtos (foto ou emoji); clique adiciona à fila | — |
| `CommandCard.tsx` | 67 | Index | Cartão da comanda (mesa, cliente, tempo, total) | — |
| `Cart.tsx` | 377 | Index | Itens (estornados riscados), quantidades, totais do backend, desconto; F7 desconto, F3 finalizar | — (callbacks para o Index) |
| `DiscountDialog.tsx` | 450 | Cart (F7) | Desconto ou acréscimo, em % ou R$; lembra o último tipo no localStorage | — (o Index chama `PUT /venda/desconto`) |
| `CancelarVendaModal.tsx` | 317 | Sidebar | Mostra o total e pede motivo (15 a 300 caracteres) | `POST /venda/aberta`, `POST /venda/estornar` |
| 🔶 `CheckoutScreen.tsx` | 2628 | Index (F3) | Tela de pagamento em 3 colunas: formas (fixas, favoritas, escondidas, modo edição), resumo, pagamentos lançados; roteia para cada diálogo; fluxo NFC-e; F1–F4 | `useFormasPagamento`, `useFormasPagamentoPreferencias`, `useLojaInfo`, `VendaContext`; `GET /venda/formapagto`, `POST /venda/formapagto/{add,delete,edit,prazo}`, `POST /nfce/{verificar,validar-ncm,emitir,imprimir,cancelar}`, `POST /venda/aberta` |
| `PaymentCardRenderer.tsx` | 644 | Checkout | Cartões de pagamento agrupados por `ItemParcela`, com detalhes (documento, banco, cheque, cartão, delivery); editar e excluir | — |
| `AddPaymentModal.tsx` | 273 | Checkout | Valor em centavos com troco e pendente (dinheiro e formas simples) | — |
| `EditPaymentDialog.tsx` | 288 | Checkout | Edita valor, prazo ↔ vencimento e nº do documento | — (o Checkout chama `/venda/formapagto/edit`) |
| 🔶 `ParcelamentoDialog.tsx` | 1532 | Checkout (prazo, cheque, PIX, demais) | Wizard Valor → Entrada → Parcelas, com conta bancária e cheque; verificação de crédito e senha | `useContasBancarias`, `useBancos`, `VendaContext`; `GET /cliente/contasbancarias`, `POST /venda/formapagto/credito/verificar`, `POST /operador/ultimoacesso`, `POST /operador/pedirsenha` |
| `SelecionarContaBancariaDialog.tsx` | 384 | Parcelamento | Escolhe, cria ou exclui conta de cheque do cliente | `POST /cliente/contabancaria/delete` |
| `SenhaLiberacaoDialog.tsx` | 577 | Parcelamento | Operador + senha (teclado), dupla liberação em 2 etapas, nível de acesso | `POST /operador/validarsenha` |
| `CupomEspecialDialog.tsx` | 487 | Checkout (forma 7) | Valor, depois escolha da forma de pagamento fiscal | `useFormasPagamentoNFCe` (`GET /nfce/formapagto`) |
| 🔶 `DeliveryDialog.tsx` | 1736 | Checkout (103/17) | Wizard Valor → Telefone → (seleção) → Endereço → Entrega → Observação | `useEstadosBrasileiros`, `useCidadesPorEstado`, `useLojaInfo`, `useMotoboys`, `buscarClientePorTelefone` |
| 🔶 `CartaoPOSDialog.tsx` | 1490 | Checkout (601) | Wizard de 6 passos: valor, adquirente, bandeira, opção, parcelas, autorização | `useAdquirentesCartao`, `useBandeirasCartao`, `usePlanoCartao` |
| `CartaoTEFDialog.tsx` | 886 | Checkout (602) | Ativa o pinpad, cobra via agente local e grava no backend | `POST /venda/tef/ativar-pinpad`, `v2/*`, `POST /venda/tef/finalizar-transacao`, `useLojaInfo`, `VendaContext` |
| `CancelarTEFDialog.tsx` | 501 | Checkout (excluir TEF) | Cancela no pinpad e grava o cancelamento | `POST /venda/tef/ativar-pinpad`, `v2/*`, `POST /venda/tef/cancelar-transacao` |
| 🔶 `TEFAdminDialog.tsx` | 1364 | Sidebar | Reimpressão, cancelamento, carga de tabelas, desativação, pendentes | `POST /venda/tef/ativar-pinpad`, `POST /venda/tef/reimprimir-comprovante`, `v2/*` |
| `EmitirNFCeDialog.tsx` | 659 | Checkout | Destinatário (CPF/CNPJ com teclado virtual), e-mail, endereço de entrega, tipo de impressão (F2/F3/F4/F6), alerta de certificado | `GET /cliente/documento`, `useEstadosBrasileiros`, `useCidadesPorEstado`, `useLojaInfo` |
| `ValidarNCMDialog.tsx` | 400 | Checkout | Corrige NCMs pendentes, com validação remota por NCM | `POST /nfce/validar-ncm-cadastro`, `POST /nfce/corrigir-ncm` |
| `NFCeJaEmitidaDialog.tsx` | 237 | Checkout | Dados da nota já emitida; imprimir, cancelar (justificativa) e e-mail | — (callbacks) |
| `NFCeSuccessDialog.tsx` | 84 | Checkout | Confirmação da emissão e botão imprimir | — |
| `NumericKeypad.tsx`, `VirtualKeyboard.tsx` | 44, 102 | vários | Teclados de toque | — |
| `components/ui/**` | — | — | shadcn/Radix (gerado) | — |

## 3. Propostas de quebra dos arquivos grandes

### 3.1 🔶 `CheckoutScreen.tsx` (2628 linhas)
| Peça nova | Origem (linhas) | Responsabilidade |
|---|---|---|
| `types/checkout.ts` | 71-123, 282-350 | Tipos `Payment` e `PaymentAPIResponse` |
| `lib/checkout/mapPagamentoApi.ts` | 376-436 | Função pura: resposta de `/venda/formapagto` → `Payment` (testável) |
| `hooks/useCheckoutPagamentos.ts` | 125, 270-279, 353-484 | Estado dos pagamentos, recarga, listener `online`, `remaining` e `canFinalizeSale` |
| `hooks/useRoteadorFormaPagamento.ts` | 511-638 | Mapa código → diálogo (1, 7, 103/17, 601, 602, padrão = parcelamento), cliente obrigatório, consulta de prazo |
| `hooks/useAdicionarPagamento.ts` | 640-1233, 1845-1928 | Um builder por cenário (dinheiro, POS, parcelamento + cheque, cupom especial, delivery + refresh, genérico); erro FK e validação de troco centralizados |
| `hooks/useRemoverEditarPagamento.ts` | 1235-1445 | Desvio TEF → cancelamento, delete e edit |
| `hooks/useFluxoNFCe.ts` | 1465-1843 | verificar → validar NCM → emitir → imprimir/cancelar, com o estado dos 5 diálogos |
| `hooks/useAtalhosCheckout.ts` | 487-509 | F1–F4 (corrige o F2, que hoje não abre o POS) |
| `components/checkout/PainelFormasPagamento.tsx` | 1937-2207 | Coluna esquerda: favoritos, normais, escondidos, modo edição |
| `components/checkout/PainelResumoVenda.tsx` | 2210-2314 | Cliente, total, pago, falta/troco |
| `components/checkout/ListaPagamentos.tsx` | 2317-2364 | Progresso + `PaymentCardRenderer` |
| `components/checkout/RodapeCheckout.tsx` | 2369-2425 | NFC-e, NF-e, Impressões, Confirmar |
| `components/checkout/DialogosCheckout.tsx` | 2428-2626 | Montagem dos diálogos |
| `components/checkout/EmitindoNFCeOverlay.tsx` | 2552-2575 | Overlay da emissão |

### 3.2 🔶 `DeliveryDialog.tsx` (1736 linhas), em `components/delivery/`
| Peça | Origem (linhas) |
|---|---|
| `useDeliveryWizard` (passos, avanço/volta, validações por passo) | 102-117, 530-605 |
| `useDeliveryCliente` (telefone, busca, status inserir/editar/outro endereço) | 119-150, 391-528 |
| `useDeliveryDefaultsLoja` (UF/cidade da loja; hoje repetido 4×) | 230-244, 471-479, 493-500, 512-519 |
| `DeliveryStepper`, `DeliveryResumo` | 610-647, 770-813 |
| `StepValor` + `CentsKeypad` reutilizável (também para taxa e valor pago) | 314-389, 650-745, 1395-1425, 1490-1512 |
| `StepTelefone` | 747-768, 816-927 |
| `StepSelecaoCliente` | 930-1043 |
| `StepEndereco` + `UfCidadeSelect` (compartilhado com a NFC-e) | 280-312, 1046-1319 |
| `StepEntrega` (taxa, forma, troco, motoboy; formas em constante) | 194-203, 1322-1607 |
| `StepObservacao` | 1610-1652 |
| `DeliveryDialog` (contêiner, ~150 linhas) | 1654-1736 |

### 3.3 🔶 `ParcelamentoDialog.tsx` (1532 linhas), em `components/parcelamento/`
| Peça | Origem (linhas) |
|---|---|
| `lib/cheque-digitos.ts` (`calcularDigitoAgencia`, `calcularDigitoVerificador`; puras) | 270-303 |
| `lib/prazo-datas.ts` (data ↔ prazo; corrigir o bug de UTC do `toISOString`) | 305-317 |
| `useParcelamentoForm` (estado, reset, teclado de centavos, preview) | 248-367, 551-582, 796-808 |
| `useContaCheque` (carregar/preencher/limpar, `StatusConta`) | 100-117, 377-426, 492-549, 1301-1320 |
| `useLiberacaoCredito` (crédito → último acesso → pedir senha → validar) | 225-246, 584-794 |
| `StepValor` | ~876-983 |
| `StepEntrada` | ~984-1101 (+ navegação 136-150) |
| `StepParcelas` (inclui conta bancária e mesmo dia do mês) | ~1102-1240 (+ 153-177) |
| `ChequeForm` | ~1241-1410 (+ 179-223) |
| `AlertaRestricaoCredito` | 1421-1486 |
| `ParcelamentoDialog` (casca) | 813-875, 1487-1530 |
A validação dos obrigatórios do cheque está duplicada (595-611 e 681-698) e deve virar uma função só.

### 3.4 🔶 `CartaoPOSDialog.tsx` (1490 linhas), em `components/cartao-pos/`
| Peça | Origem (linhas) |
|---|---|
| `useCartaoPOSWizard` (estado, passos, validação, montagem do `CartaoPOSData`) | 53-87, 244-409 |
| `useCartaoPOSCatalogo` (adquirentes, bandeiras, plano, padrões, opções e parcelas) | 89-242 |
| `useValorCentavosKeypad` (compartilhado com AddPaymentModal e TEF) | 411-465 |
| `useWizardFocus` (navegação por teclado) | 467-858 |
| `POSHeader`, `POSStepper`, `ResumoValores` | 866-946 |
| `StepValor` / `StepAdquirente` / `StepBandeira` / `StepOpcaoPagamento` / `StepParcelas` / `StepCvAutorizacao` | 948-1031 / 1033-1145 / 1147-1234 / 1236-1317 / 1319-1386 / 1388-1452 |
| `WizardFooter` | 1454-1490 |

### 3.5 🔶 `TEFAdminDialog.tsx` (1364 linhas), em `components/tef/`
| Peça | Origem (linhas) |
|---|---|
| `usePinpadTEF` (ativar, status, init, carga, desativar; **compartilhado com CartaoTEF e CancelarTEF**, que hoje copiam a lógica: CT:84-177, CC:62-158) | 105-337 |
| `useTEFPendentes` (listar, confirmar, desfazer, reimprimir) | 345-496 |
| `useTEFReimpressaoCancelamento` | 498-558, 606-680 |
| `TEFStatusPanel` (reutilizável nos 3 diálogos) | 724-769 |
| `TEFAdminMenu` | 771-808 |
| `NsuKeypadStep` (um componente parametrizado para reimpressão e cancelamento, hoje 2 blocos quase iguais) | 810-927, 929-1046 |
| `PendentesTable` | 1048-1171 |
| `ComprovanteViewerDialog` | 1173-1226 |
| `ConfirmarAcaoPendenteAlert` | 1228-1346 |

### 3.6 🔶 `pages/Index.tsx` (1208 linhas)
| Peça | Origem (linhas) | Responsabilidade |
|---|---|---|
| Remover mocks | 39-59, 171-183 | Produtos e comandas de exemplo (na V2, mostrar estado de erro) |
| `hooks/useVendaAtual.ts` | 88-123, 185-298 | Estado de carrinho, totais e descontos; recuperação via `/venda/aberta`; `resetarEstadoVenda`; mapeador puro `mapItemVenda` (o mesmo bloco `setTotaisVenda/setDescontosVenda` aparece 6×: 257-272, 433-449, 510-526, 610-618, 687-703, 761-777 → `aplicarTotais(totais)`) |
| `hooks/useFilaProdutos.ts` | 105-107, 304-338 | Fila serial de adição |
| `hooks/useItensVenda.ts` | 340-714 | `adicionarProduto` (nova venda automática + add/PUT), `alterarQuantidade`, `estornarItem` |
| `hooks/useDescontoVenda.ts` | 720-835 | `PUT /venda/desconto` + aplicação dos `itens` rateados |
| `hooks/useClienteVenda.ts` | 131-157, 1152-1194 | `hasPayments`, troca de cliente (`/venda/cliente/atualizar`), bloqueio com pagamentos |
| `components/pdv/PdvLayout.tsx` | 879-946 | Header + ServerStatusAlert + AppSidebar (hoje duplicado entre caixa aberto e fechado) |
| `components/pdv/BarraAcoesPdv.tsx` | 1012-1064 | Botões Produtos / Comandas / Buscar cliente / Capturar peso (`useBalanca`) |
| `components/pdv/PainelCatalogo.tsx` | 1066-1090 | Grade de produtos + comandas |
| `components/pdv/DialogosPdv.tsx` | 1117-1194 | QuantityKeypad ×2, CancelarVendaModal, CustomerSearchDialog |
| `pages/Index.tsx` (casca) | 61-87, 869-1115 | Composição; `handleConfirmSale` passa a chamar a futura rota de finalização |

## 4. Observações de UX/compatibilidade para a V2
- **Teclado:** F1 (dinheiro), F2 (POS, quebrado), F3 (TEF no Checkout e finalizar no Cart, o que conflita), F4 (PIX), F7 (desconto), F9 (cliente). No EmitirNFCe: F2/F3/F4/F6 para tipo de impressão e F9 para busca (não implementada).
- **Foco:** o `SearchBar` "rouba" o foco a cada 1 s (`SearchBar.tsx:68-75`); um leitor de código de barras escreveria na busca, mas a busca não faz nada. Decidir se a V2 implementa busca por código/descrição (exige rota nova ou filtro local).
- **Toasts:** o projeto usa duas bibliotecas (sonner e shadcn `useToast`); padronizar.
