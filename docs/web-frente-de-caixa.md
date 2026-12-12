# Web — Frente de caixa (WEB-1, onda B)

Porta da `pages/Index.tsx` do legado e dos componentes de venda para `apps/web`.
Contratos em `packages/shared` (não alterados). Toda chamada passa pelo BFF `/api/pdv/*`.

## Estrutura

| Módulo | Conteúdo |
|---|---|
| `modules/pdv` | `FrenteDeCaixa` (gate do caixa + menu TEF via `useAcaoMenuTefAdmin` do WEB-3), `TelaVenda` (composição itens ↔ checkout), `BarraAcoesPdv`, `PainelCatalogo`, `hooks/use-atalhos-frente.ts`; chip "Venda" no `PdvHeader`; `PdvShell` envolve tudo no `VendaProvider` |
| `modules/venda` | `api/venda-api.ts`, `lib/mapeamentos.ts` (resposta → carrinho), `hooks/venda-context.tsx` (contrato preservado), `use-venda-atual.ts` (núcleo: venda, carrinho, fila serial), `use-itens-venda.ts`, `use-desconto-venda.ts`, `components/CancelarVendaDialog.tsx` |
| `modules/carrinho` | `lib/carrinho.ts` (reducer + totais exibidos), `lib/desconto.ts` (teclado do desconto), `Carrinho`, `LinhaItemCarrinho`, `DescontoDialog` |
| `modules/produtos` | `lib/busca.ts` (`N*M`, código/EAN/descrição), API (`/produtos`, `/balanca/peso`), `BarraBusca`, `TecladoQuantidade`, `GradeProdutos` |
| `modules/comandas` | `GET /comandas/pdv` (60 s), `CartaoComanda` |
| `modules/cliente` | `lib/cliente.ts` (8 filtros, máscaras), `BuscaClienteDialog` (contrato preservado), `SeletorCliente`, `CartaoCliente`, `use-cliente-venda.ts` |
| `modules/liberacao` | `lib/liberacao.ts`, `use-fluxo-liberacao.ts` (máquina de estados), `use-pedir-liberacao.tsx` (`pedir`/`comLiberacao`), `SenhaLiberacaoDialog` (contrato preservado) |

## Fluxos

- **Recuperar venda**: ao montar a `TelaVenda`, `POST /venda/aberta`; `N_CodigoCupom 0` = sem venda.
- **Nova venda**: menu "Nova venda" ou automática no 1º item (`POST /venda/nova`).
- **Adicionar item**: Enter na busca; código, EAN, descrição única; `N*M` define a quantidade N×M (calculadora do legado), ou adiciona o produto com quantidade N quando M é um EAN. Produto em KG lê `GET /balanca/peso`. Item já ativo do mesmo produto → `PUT /venda/item` com a soma; senão `POST` de inclusão. Mutações de itens passam por fila serial.
- **Quantidade/estorno**: `PUT /venda/item`; se a API pedir liberação → `SenhaLiberacaoDialog` op 31 e reenvio com `id_liberacao`.
- **Desconto/acréscimo**: `PUT /venda/desconto` (% ou R$); acima do teto → op 32.
- **Cliente (F9)**: `/cliente/consultar` + `/venda/cliente/atualizar`. Bloqueado com pagamento lançado (aviso). Cliente escolhido antes de existir venda fica pendente e é aplicado na abertura.
- **Cancelar venda**: motivo de 15 a 300 caracteres → liberação op 30 (dupla quando a operação exige) → `/venda/estornar` com o operador liberador real e `id_liberacao`.
- **Pagamento (F3)**: alterna para a `CheckoutScreen` (WEB-2); `onVendaConcluida` limpa a venda.
- **Saída**: `setBloquearSaida(true)` enquanto há venda aberta.

## Atalhos

| Tecla | Ação |
|---|---|
| F3 | Abrir/fechar pagamento |
| F7 | Desconto/acréscimo |
| F9 | Buscar cliente |
| `+` | Teclado de quantidade |
| Enter | Adicionar o que está na busca |
| `N*M` | Quantidade = N×M; se M for EAN, adiciona o produto com quantidade N |
| Esc | Fecha diálogos (no desconto, zera o valor antes de fechar) |
| Desconto | dígitos, Backspace, Delete, Enter, ←/→, ↑/↓, `-`/`+`, P/V |

Atalhos ficam inativos durante o checkout ou com diálogo aberto. A busca recupera o foco a cada 1 s quando nada editável está focado.

## Protocolo de liberação (a alinhar com a API)

O contrato não define como a API pede senha. Convenção adotada em `pedeLiberacao(resp)`:
`success:false` e (`status 403` **ou** mensagem contendo liberação/senha/autorização/supervisor).
Operações: 30 cancelar venda, 31 estornar item, 32 desconto acima do teto. `id_liberacao` vai
como número na rota.

## Desvios do legado (correções — decisoes.md §6)

- Terminal da liberação vem da sessão (legado fixava 7).
- Totais exibidos usam `??` (o `||` do legado trocava 0 pelo fallback).
- Último desconto guardado com tipo correto e só usado sem ajuste atual.
- Cliente escolhido sem venda não se perde.
- Cancelamento exige liberação e envia o liberador real.
- Sem dados mockados: erro/vazio explícitos.
- Enter na busca adiciona por código, EAN ou descrição (no legado não fazia nada); `N*EAN` só casa com EAN, para código interno curto não colidir com a conta.

## Pendências

- **Importar itens de comanda**: não há rota no contrato (`ComandaPdv` não traz itens). O clique avisa "ainda não disponível na API".
- Unidade dos itens recuperados cai em "UN" se o catálogo ainda não carregou.
