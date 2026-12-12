# Decisões pendentes

O que a V2 precisou **assumir** para funcionar e ainda precisa de confirmação de quem conhece a
operação da loja, mais as lacunas herdadas do legado. Cada item diz onde a regra mora hoje, para
a troca ser localizada.

## 1. Regras de negócio inventadas (o legado não tinha ou estavam no Delphi, fora do backup)

| Regra assumida | Valor hoje | Onde mudar |
|---|---|---|
| Teto de desconto por nível | Operador 5%, Supervisor 30%, Gerente sem teto | `pdv.access_levels.max_discount_percent` (seed `0001_reference.sql`) |
| Operações que pedem senha | Cancelar venda (liberação **dupla**), estornar item, desconto acima do teto, crédito acima do limite | `pdv.protected_operations` (códigos 26/30/31/32) |
| Janela de cancelamento da NFC-e | 30 minutos após a autorização | `PRAZO_CANCELAMENTO_MINUTOS` em `apps/api/src/modules/nfce/domain/regras.ts` |
| ICMS | 18%, CST 00, para todo item | `ALIQUOTA_ICMS_SIMULADA_BP` em `apps/api/src/modules/nfce/domain/calculos-fiscais.ts` |
| Validade do "último acesso" do operador | 60 minutos | `LIMITE_ULTIMO_ACESSO_MINUTOS` em `apps/api/src/modules/liberacao/domain/liberacao.ts` |

`EXIGIR_LIBERACAO=false` desliga o bloqueio de liberação no servidor (modo legado: a API aceita
a operação sem `id_liberacao`, como o Delphi fazia). Padrão: `true`.

## 1.1 Leitura de `public` (decisoes.md item 12) — o que ficou em aberto

| Pendência | Situação hoje | Onde mudar |
|---|---|---|
| **Código do produto: `legacy_code` × `legacy_id`** | A view usa `public.products.legacy_code` (é o que o dev tem). Na loja real o Sync grava `legacy_id` (= `N_CODIGOPRODUTO` do Firebird) e a unidade pode vir em `products.unit_code` (levantamento §2.1). Confirmar com um `pg_dump -s` de uma loja de homologação. | `create or replace view pdv.catalog_products` numa migração nova (0006+) |
| **Sem tabela de preços nem grupo/categoria em `public`** | O preço é sempre `sale_price` (tabela 1); a grade não agrupa por categoria. `price_table` da venda segue `'1'`. | view + `GET /produtos/pdv` quando `public` ganhar a informação |
| **Correção de NCM só no ERP** | `/nfce/corrigir-ncm` corrige só o item da venda e avisa para corrigir no ERP; a próxima venda do produto volta a acusar a pendência até o ERP/Sync corrigir. Falta fluxo (ou aviso ao Manager) para o cadastro ser corrigido. | `NcmService.corrigir` |
| **`pdv.products`, `pdv.product_images`, `pdv.units` obsoletas** | Ficaram órfãs (sem FK de venda/comanda) e os seeds 0001/0002 ainda as preenchem. Remover numa migração futura, depois de confirmar que nada mais lê. | migração nova + seeds novos |
| **Serviço × mercadoria e "esconder do PDV"** | `public` não tem; ficam em `pdv.product_pos_settings` (sem tela para editar — hoje só por SQL). | tela/rota de ajustes do PDV |
| **Custo do produto** | `public.products` não tem custo: `sale_items.unit_cost` vai 0 nas vendas novas (afeta `cost_total`). | view, se o ERP passar a sincronizar custo |
| **Foto** | `public` só tem URL; o front legado (que só lê base64) fica sem foto. O web novo usa `fotoUrl` e a CSP aceita imagem de qualquer host http/https. Restringir ao host do servidor de imagens quando ele for conhecido. | `apps/web/next.config.ts` |
| **Certificado e TEF ainda em `pdv`** | O emitente (dados cadastrais e ambiente) vem de `public`, mas a validade do certificado segue em `pdv.store_certificates` e as credenciais Aditum em `pdv.tef_settings` (em `public` estão cifradas com `enc:v1:` — decisão de segurança pendente, levantamento §7). | `NfceRepository.validadeCertificado`, `TefRepository.configuracao` |
| **Série da NFC-e** | Segue a do terminal (`pdv.terminals.nfce_series`); `store_profile.nfce_series` (série do emitente, usada pelos totens) é só informativa. Risco de colisão R7/R8 do levantamento continua aberto. | `NfceService.emitir` |
| **Dev × loja** | Validado só contra o banco dev (sem gatilhos de outbox, sem enums). As views só leem, então os gatilhos do Sync não afetam o PDV, mas os nomes de coluna precisam ser conferidos numa loja. | — |

## 2. Hardware e fiscal (simulados)

- **Emissor de NFC-e simulado**: gera chave de 44 dígitos válida (DV módulo 11), `tpAmb=2`, marca
  `is_simulated=true` e **não envia nada à SEFAZ**. Falta decidir o emissor real (ACBr? serviço do
  EasyERP? certificado A1 por loja?). A porta é `EmissorFiscal`; só o adaptador muda.
- **Impressora**: grava o texto em `apps/api/var/impressoes/`. Falta saber o modelo (Elgin, Bematech,
  Epson?) e se imprime por spooler do Windows ou ESC/POS direto.
- **Balança**: devolve `SIMULATED_SCALE_WEIGHT`. Falta modelo e protocolo (Toledo/Filizola, serial).
- **TEF**: o navegador fala direto com `https://localhost:4090/v2` (cliente TEF da máquina), como no
  legado. Não foi testado com o cliente TEF real nesta máquina.

## 3. Telas que o legado também não tinha

No legado esses itens do menu apontavam para rotas inexistentes (caíam no "Página não encontrada").
Na V2 aparecem **desabilitados**: Suprimento, Sangria, **Fechamento de caixa**, Tabela de preços,
Lançar vendedor, Consultar vendas, Comandas, Controle de delivery, NFe/NFC-e emitidas,
Configurações, Solicitar suporte, Abrir gaveta.

**Fechamento de caixa** é o mais urgente: hoje o caixa abre e nunca fecha pela tela. A tabela
`pdv.cash_sessions` já tem `closed_at`, `closing_amount` e `closed_by_supervisor_id`; falta a rota e a tela.

Consequência prática de não haver "NFC-e emitidas": a NFC-e só pode ser cancelada pela tela enquanto
a venda dela ainda está aberta (`NFCeJaEmitidaDialog`). Depois de finalizada, só pela API
(`POST /api/nfce/cancelar`).

## 4. Comportamentos mantidos do legado que valem rever (UX)

- **Pix abre o assistente de "Parcelamento automático"** (3 passos para 1 parcela à vista). O legado
  faz isso com toda forma que não seja dinheiro, cupom especial ou delivery. Sugestão: formas com
  `max_installments = 1` lançarem direto, como o dinheiro.
- **Importar itens de uma comanda para a venda**: o legado só mostrava um aviso; a V2 faz o mesmo.
- A lista de liberadores é carregada quando o diálogo de senha abre; um supervisor cadastrado com o
  diálogo aberto só aparece ao reabrir.

## 5. Dívidas técnicas conhecidas

- Contrato `VendaParaFiscal.customer.code` (shared) é numérico, mas o código do cliente é texto; a
  API manda o id numérico mais `codeText`. Unificar quando o emissor real entrar.
- Comentário de `vendaFinalizarErro` (shared) ainda cita 409.
- Sem configuração de ESLint (só `tsc` e testes como gate).

## 6. Achados da revisão de código ainda abertos (MÉDIA/BAIXA)

Os quatro achados de severidade ALTA (redução de quantidade sem liberação, teto de desconto burlável,
edição de fiado sem checar limite, TEF cancelado contando como pago) foram corrigidos. Seguem os que
dependem de decisão ou do emissor real:

- **Identidade do terminal vem do cliente** (`codigo_terminal` no login / cookie `pdv_terminal`, que não
  é httpOnly). Qualquer operador pode entrar "como" outro terminal. Por isso, hoje:
  - NFC-e (`emitir`, `cancelar`, `verificar`, `imprimir`) não confere se a venda é do terminal da sessão;
  - `POST /tef/ativar-pinpad` devolve o token Aditum de qualquer loja/terminal informado no corpo;
  - `POST /tef/eventos` aceita `codigo_terminal` livre.
  Correção de verdade: amarrar o terminal à máquina (certificado, chave cadastrada por PDV ou pareamento
  pelo Manager) e usar só o terminal do token nessas rotas.
- **Cancelamento de NFC-e não pede liberação de supervisor.** Decidir se deve pedir.
- **Emissão de NFC-e chama o emissor dentro da transação do banco.** Com o emissor simulado não há
  efeito; com a SEFAZ real, uma nota autorizada pode ficar sem registro se o COMMIT falhar. Ao plugar o
  emissor real: reservar número e gravar `pending` antes, chamar a SEFAZ fora da transação, gravar o
  retorno depois e ter rotina de consulta por chave para recuperar notas órfãs.
- **NSU/valor do TEF não são conferidos com a Aditum** — a API confia no que o navegador manda.
- **Limite de crédito com corrida**: dois terminais lançando fiado para o mesmo cliente ao mesmo tempo
  passam os dois pelo limite (falta `for update` no cliente).
- **Venda de caixa vencido/dia anterior continua editável** (`vendaTravada` não olha o status do caixa).
- **Duas 2ª etapas simultâneas da mesma 1ª etapa** podem gerar duas liberações (exige duas senhas
  digitadas ao mesmo tempo; risco baixo).
