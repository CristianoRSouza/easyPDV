# Web: donos das telas e contratos entre módulos (onda B)

Leia junto com `web.md`, `arquitetura.md`, `decisoes.md`, `inventario/telas.md`, que traz a proposta de quebra dos arquivos grandes, e `contratos.md`.

## Regras comuns

- **Visual Navy Trust:** escuro, com os tokens de `globals.css`, os primitivos de `@/shared/ui/primitives`, lucide e sonner. Nada de cor crua (`bg-[#…]`, `text-white`). A referência visual viva é `Desktop\oficiais\EasyFoodManager-V2` (só leitura).
- **Fluxo e atalhos iguais ao legado:** F1 a F9, Esc, Enter, navegação por teclado, foco no campo de busca e teclados de toque (`@/shared/ui/TecladoNumerico`). O PDV é operado no teclado e no touch.
- **Organização por módulo:** `src/modules/<dominio>/{api,components,hooks,lib}`.
  - Só a camada `api` chama `apiClient` (`@/shared/http/api-client`).
  - Componentes não fazem fetch; os hooks usam TanStack Query.
  - Os tipos vêm de `@easypdv/shared` (os contratos das rotas).
- **Sem arquivo gigante:** siga a quebra proposta em `inventario/telas.md` §3. Componentes com mais de ~300 linhas devem ser divididos.
- **Corrija os bugs do legado** listados em `decisoes.md` item 6:
  - terminal da sessão;
  - data de Brasília;
  - envio de `ManterMesmoDiaMes`, cupom especial, adquirente, bandeira e CV/DOC;
  - F2 abrindo o POS.

  Cada correção leva um comentário curto explicando a diferença em relação ao legado.
- **Testes:** Vitest + Testing Library ao lado do código, cobrindo as funções puras (`lib/`) e os fluxos principais de cada diálogo, com `apiClient` mockado. Antes de terminar, rode em `apps/web`: `npx tsc --noEmit`, `npx vitest run` e `npx next build`, todos verdes.
- **Arquivos dos outros:** cada dono só edita os arquivos dos próprios módulos. Os arquivos de contrato abaixo **já existem como esqueleto**. O dono substitui a implementação **mantendo a API pública**; quem consome importa do caminho combinado.

## Donos

| Dono | Módulos | Telas do legado |
|---|---|---|
| WEB-1 (frente de caixa) | `venda`, `produtos`, `comandas`, `carrinho`, `cliente`, `liberacao`, `pdv` (a página `(pdv)/page.tsx` e a `FrenteDeCaixa`) | `Index.tsx`, `SearchBar`, `QuantityKeypad`, `ProductGrid`, `CommandCard`, `Cart`, `DiscountDialog`, `CancelarVendaModal`, `CustomerSelector`, `CustomerSearchDialog`, `SenhaLiberacaoDialog`, `VendaContext` |
| WEB-2 (checkout) | `checkout`, `pagamentos`, `parcelamento`, `cartao-pos`, `delivery`, `nfce`, `cupom-especial` | `CheckoutScreen`, `PaymentCardRenderer`, `AddPaymentModal`, `EditPaymentDialog`, `ParcelamentoDialog`, `SelecionarContaBancariaDialog`, `CupomEspecialDialog`, `DeliveryDialog`, `CartaoPOSDialog`, `EmitirNFCeDialog`, `ValidarNCMDialog`, `NFCeJaEmitidaDialog`, `NFCeSuccessDialog` |
| WEB-3 (TEF) | `tef` | `CartaoTEFDialog`, `CancelarTEFDialog`, `TEFAdminDialog`, cliente do agente local `https://localhost:4090/v2` (`ROTAS_AGENTE_TEF` do shared) |

O menu lateral (`modules/pdv`, já existente) liga as ações com `useRegistrarAcaoMenu(id, executar, habilitada)`:
- "Nova venda" e "Cancelar venda" são do WEB-1;
- "Administrativo TEF" é do WEB-3: um hook `useAcaoMenuTefAdmin()` em `modules/tef`, que o WEB-1 monta na `FrenteDeCaixa`.

## Contratos (esqueletos já criados)

| Arquivo | Dono | API pública |
|---|---|---|
| `modules/venda/hooks/venda-context.tsx` | WEB-1 | `VendaProvider`, `useVenda()` → `{ vendaAberta: { n_controlecaixa, n_codigocupom, d_data?, cliente? } \| null, definirVenda, recarregar }` |
| `modules/liberacao/components/SenhaLiberacaoDialog.tsx` | WEB-1 | `{ open, onOpenChange, codigoOperacao, mensagem, observacao?, n_controlecaixa?, n_codigocupom?, onLiberado({ idLiberacao, codigoOperadorLiberou }) }`. É **autocontido**: faz ultimoacesso → pedirsenha → validarsenha, com dupla liberação. |
| `modules/cliente/components/BuscaClienteDialog.tsx` | WEB-1 | `{ open, onOpenChange, onSelecionar(ClienteSelecionado) }` |
| `modules/checkout/components/CheckoutScreen.tsx` | WEB-2 | `{ onVoltar, onVendaConcluida, onBuscarCliente? }`. É **autocontido**: lê `useVenda()` e busca itens, totais e pagamentos na API. Fecha a venda com `POST /venda/finalizar` (`decisoes.md` item 1). |
| `modules/tef/components/CartaoTEFDialog.tsx` | WEB-3 | `{ open, onOpenChange, valorRestante, valorTotalVenda, permitirTroco?, onPagamentoRegistrado() }`. É **autocontido**: pinpad, agente e `finalizar-transacao`. |
| `modules/tef/components/CancelarTEFDialog.tsx` | WEB-3 | `{ open, onOpenChange, transacao, n_controlecaixa, n_codigocupom, onCancelado() }` |
| `modules/tef/components/TEFAdminDialog.tsx` | WEB-3 | `{ open, onOpenChange }`. Registra no backend cada cancelamento, confirmação e desfazimento (`POST /tef/eventos`, `decisoes.md` item 7). |
| `modules/tef/hooks/use-acao-menu-tef-admin.tsx` | WEB-3 | `useAcaoMenuTefAdmin(habilitada = true)` → elemento do `TEFAdminDialog`. A `FrenteDeCaixa` chama o hook e renderiza o elemento; o hook registra "Administrativo TEF" no menu. |
| `modules/tef/hooks/use-registros-tef-pendentes.ts` | WEB-3 | `useRegistrosTefPendentes({ n_controlecaixa, n_codigocupom } \| null)` → aprovações TEF ainda não gravadas na venda. O checkout não deve chamar `/venda/finalizar` com a lista não vazia (ver `web-tef.md`). |

Se um contrato precisar mudar, altere este arquivo e avise no relatório final.
