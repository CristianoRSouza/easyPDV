# Decisões sobre as ambiguidades do legado

Tomadas em 2026-12-10, a partir de `docs/inventario/` (numeração igual à do resumo do inventário). Valem para a API, o web e o banco. Os itens marcados **[confirmar]** dependem de quem conhece o Delphi real e estão repetidos em `decisoes-pendentes.md`.

## Princípio

A **API** é compatível com o front legado: mesmas rotas, métodos, nomes de campo com a mesma capitalização, mesmos envelopes por rota e mesmos textos que o front compara. Assim, o PDV antigo, apontado para `http://localhost:8888`, funciona sem mudança. É a prova de paridade.

O **web novo** consome a mesma API, mas não repete os bugs do front antigo (ver item 6).

## Decisões

1. **Finalizar venda.** A V2 ganha `POST /venda/finalizar` (`{ n_controlecaixa, n_codigocupom }`). A rota confere se os pagamentos cobrem o total menos o desconto e marca a venda como `closed`. Para o front legado continuar funcionando, `POST /nfce/emitir` também finaliza a venda, se ela estiver aberta e paga. O web novo chama `/venda/finalizar` antes de emitir a nota.
2. **Status HTTP.** Erro de negócio devolve o **mesmo status que o Delphi usava**, com o corpo JSON da família da rota: 400 em validação, 404 em não encontrado, 409 em conflito de estado. **401 só para token ausente ou inválido.** Senha errada no login devolve 200, com `success:false` e mensagem, porque um 401 ali derrubaria a tela.
3. **"Não há venda aberta".** `POST /venda/aberta` sempre devolve o objeto `venda`, com `Success:false` e `Header.N_CodigoCupom: 0` quando não há venda.
4. **Envelopes.** Cada rota mantém a família de envelope descrita em `inventario/rotas.md`. Os contratos Zod de `@easypdv/shared` descrevem o formato **exato** de cada rota. Não existe envelope "padronizado" na API.
5. **Textos e tipos exigidos ao pé da letra** (`"NFC-e emitida com sucesso."`, `icms_total_nota` como string com vírgula, `cod_terminal` × `codigo_terminal`, as descrições "DINHEIRO"/"PIX", os códigos -1/-2): mantidos exatamente.
6. **Bugs do front legado.** A API aceita o que o legado manda: terminal 7 fixo, data UTC, data ISO completa no `/edit`. O web novo corrige:
   - manda o terminal da sessão;
   - calcula a data em `America/Sao_Paulo`;
   - envia o `ManterMesmoDiaMes` escolhido;
   - envia código e descrição do cupom especial, além de adquirente, bandeira e CV/DOC.

   Na API esses campos são **opcionais** e gravados quando vêm.
7. **TEF.**
   - **Idempotência por NSU:** `unique (terminal, nsu)` em `pdv.tef_transactions`. Repetir `finalizar-transacao` com o mesmo NSU devolve o mesmo pagamento e não duplica. O valor do pagamento é **sempre o da autorização gravada**: reenvio com o mesmo NSU e outro valor → 409.
   - **Cancelamento tira o pagamento da venda.** `cancelar-transacao` e os eventos `CANCELAMENTO`/`DESFAZIMENTO` de `POST /tef/eventos` marcam a transação (`cancelled`/`reversed`) e, se a venda está **aberta**, apagam o lançamento de `sale_payments` (como o `/venda/formapagto/delete`) e recalculam os totais, na mesma transação. A transação TEF fica, com `sale_id`, para auditoria. O evento grava `pagamento_removido`, e o `/venda/formapagto/delete` que o front legado manda logo depois responde sucesso (paridade). O web novo não chama mais o delete.
   - **Venda já fechada:** a API **não reabre** e não mexe no pagamento (a NFC-e pode ter saído). O cancelamento no cartão é registrado (status + evento com `venda_fechada: true`, log de aviso), e o `cancelar-transacao` responde **409** orientando a cancelar a venda/NFC-e. Pelo `/tef/eventos` (administrativo, com fila local no web) responde 200, com o evento marcado, para não ficar reenviando.
   - **Ordem de gravação:** toda autorização aprovada é gravada **antes** de virar pagamento.
   - **Pendências:** o web novo chama a rota antes de a venda poder ser fechada.
   - **Administrativo TEF:** cancelamento, confirmação e desfazimento passam a ser registrados via `POST /venda/tef/cancelar-transacao` e por um novo `POST /tef/eventos`, para auditoria.
8. **Liberação por senha.**
   - Toda liberação validada em `/operador/validarsenha` gera um registro em `pdv.release_authorizations` (quem pediu, quem liberou, operação, terminal, venda, quando) e devolve um `id_liberacao`.
   - As rotas protegidas (crédito acima do limite, estorno, desconto acima do teto) aceitam `id_liberacao` **opcional**.
   - `PUT /venda/item` que **reduz** a quantidade é estorno parcial: exige a mesma liberação do estorno de item (op. 31). Aumentar é livre. Produto de unidade não fracionável (`units.is_fractional = false` e `products.is_weighable = false`) só aceita quantidade inteira (400), no add e no PUT.
   - Sem ele, a API registra o próprio operador como liberador, como o legado fazia. **[confirmar]** se a API deve passar a exigir a liberação.
9. **`/loja/pdv`** devolve também `estado`, `cidade`, `codigocidade` e `cep`. Os stubs de NFC-e do `.pas` (`chaveAcesso`, `produtos[]`) são ignorados.
10. **Terminal.**
    - O login recebe o código do terminal, que fica no token. O web novo guarda o terminal configurado na máquina num cookie de configuração.
    - O front legado não manda terminal; para ele vale o `DEFAULT_TERMINAL_ID` do `.env` da API, como a configuração do servidor no Delphi.
11. **[confirmar]**
    - `ItemParcela` agrupa as parcelas de um lançamento. Implementado assim.
    - `finalizar-transacao` grava o pagamento TEF. Implementado assim.
    - Significado do `ativa_forma_cad` e do código 4: tratado como "forma ativa no cadastro" e mantido como flag.
    - `/preferencias` aceita tanto 601/602 quanto -1/-2 e normaliza para -1/-2 no banco.

12. **Cadastros lidos de `public` (2026-12-10, decisão do usuário).** O PDV passa a **ler** produtos, dados fiscais, unidades e o emitente do schema `public` (mantido pelo EasyFood: Sync do ERP e Manager), em vez de `pdv.products`, `pdv.product_images`, `pdv.units` e dos dados cadastrais de `pdv.stores`. Base: `integracao-public-levantamento.md` §2.1, §5 e §7.
    - **Nunca grava em `public`.** Nenhum INSERT/UPDATE/DELETE do PDV em `public.*`. Vendas, comandas, caixa, clientes, pagamentos, TEF, liberações e NFC-e continuam em `pdv`.
    - **Views como único ponto de contato** (migração `0005_public_catalog.sql`): `pdv.catalog_products` (products + product_fiscal + units + `pdv.product_pos_settings`) e `pdv.store_profile` (emitente ativo de `nfce_issuer_config` + `ecb_sync.site_identity`). Nenhum outro SQL do PDV cita colunas de `public`. Se a loja real usar `legacy_id`/`unit_code` em vez de `legacy_code`/`unit_id`, ajusta-se só a view, numa migração nova.
    - **Vocabulário mantido:** `code` ← `legacy_code`, `name` ← `description`, `price` ← `sale_price`, `unit_symbol` ← `units.short_description`, `is_fractional`/`is_weighable` ← `units.is_fractional`, `cfop` (5102 se não houver `product_fiscal`), `tax_origin` ← `icms_origin`. NCM/CEST/CFOP só com dígitos; fora do tamanho, nulo (o `/nfce/validar-ncm` acusa).
    - **Grade × venda:** aparece na grade (`GET /produtos/pdv`) o produto ativo e não escondido (`pdv.product_pos_settings.hide_on_pos`, tabela do PDV, sem FK). Vende pelo código o ativo, mesmo escondido (como o `show_on_pos` do legado). Inativo não aparece nem vende (404).
    - **Snapshot no item, sem FK.** `pdv.sale_items` e `pdv.tab_items` guardam `product_public_id` (uuid, sem FK — o Sync pode apagar/recriar o produto), `product_catalog_code` e o snapshot (nome, unidade, NCM, CFOP, CEST, origem, serviço, fracionável). `product_id` ficou nulo/obsoleto e as FKs para `pdv.products` saíram. A venda não muda se o cadastro mudar; a fração (balança) é decidida pelo snapshot.
    - **Loja:** `pdv.stores` continua âncora das FKs (terminal, caixa, NFC-e, certificado). Razão social, CNPJ, IE, CRT, endereço e ambiente (cabeçalho `/loja/pdv`, emitente do XML/DANFE, CNPJ do pinpad TEF) vêm de `pdv.store_profile`. Sem emitente ativo: erro 404 PT-BR "Nenhum emitente ativo cadastrado para a loja…". O PDV é loja única (levantamento §5): todos os registros de `pdv.stores` usam o mesmo emitente.
    - **`/nfce/corrigir-ncm` corrige só a venda.** Contrato HTTP igual (mesmos campos), semântica nova: atualiza apenas `sale_items.ncm` do item da venda informada; não toca o cadastro (o Sync sobrescreveria). Sucesso traz em `msgErro` o aviso "NCM corrigido somente nesta venda. Corrija o cadastro do produto no ERP…"; item sem venda (`n_controlecaixa`/`n_codigocupom` 0) vira erro do item orientando corrigir no ERP. O web mostra o aviso no toast. `/nfce/validar-ncm` lê o NCM do snapshot; `/nfce/validar-ncm-cadastro` continua validando o código na tabela `pdv.ncm_codes`.
    - **Foto:** `public` só tem URL (`image_url`). `GET /produtos/pdv` devolve `foto: ""` e o campo **novo e opcional** `fotoUrl` (aditivo no shared; o front legado ignora e fica sem foto). `foto_base64` de `/venda/aberta` vai `""` (o web usa a foto do catálogo). A CSP do web aceita `img-src http: https:`, porque o host do servidor de imagens da loja não é fixo.
    - **Tabelas antigas:** `pdv.products`, `pdv.product_images`, `pdv.units` ficam no banco, órfãs e comentadas como obsoletas; os seeds antigos continuam a preenchê-las. Remoção numa etapa futura.
    - **Testes:** o `easypdv_test` não tem o `public` do EasyFood. `db/test-support/public-stub.sql` (DDL tirado do dev com `pg_dump -s`) e `public-test-data.sql` (dados) são aplicados pelo `npm run db:test` — **só** no banco de teste (os dois arquivos recusam outro banco).

## Hardware e fiscal

Hoje tudo simulado; cada item fica atrás de uma porta (interface) na API:

| Porta | Adaptador simulado (padrão) | Adaptador real (depois) |
|---|---|---|
| `Balanca` | peso configurável pelo `.env` (`SIMULATED_SCALE_WEIGHT`) | serial/DLL |
| `Impressora` | grava o cupom em texto em `var/impressoes/` e no log | ESC/POS por TCP 9100 |
| `EmissorFiscal` (NFC-e) | gera chave de 44 dígitos válida (DV módulo 11), protocolo e XML de homologação **marcados como simulados** | ACBr ou integração com a SEFAZ |

O agente TEF local (`https://localhost:4090/v2`) **não** passa pela API: ele roda na máquina do caixa e o navegador chama direto, como no legado.
