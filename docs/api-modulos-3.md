# API — módulos `nfce` e `impressao` (API-3, onda B)

Código em `apps/api/src/modules/nfce/` e `apps/api/src/modules/impressao/`. Contratos de entrada e saída
em `packages/shared/src/contratos/nfce.ts` e `hardware.ts`. Convenções em `api-convencoes.md`.

## Rotas

Todas exigem o Bearer do operador. Todas respondem HTTP 200 no sucesso; no erro, o status do item 2 de
`decisoes.md` (400 validação, 403 certificado, 404 não encontrado, 409 conflito de estado), com o
corpo no envelope da rota.

| Rota | Envelope de erro | O que faz |
|---|---|---|
| `POST /nfce/verificar` | `{ success:false, statusCode, msgErro }` | Se a venda tem NFC-e **autorizada**: `ja_emitida:true` e os dados do `NFCeJaEmitidaDialog` (número, chave, série, emissão ISO, `tempo_desde_emissao` pronto, `minutos_desde_emissao`, total, `cstat`). Senão `ja_emitida:false`. Certificado vencido: **403** "Certificado Digital Vencido…" (só quando ainda não há nota; com nota emitida a tela de reimpressão continua acessível). `alerta_certificado` quando o certificado vence em até 30 dias. |
| `POST /nfce/validar-ncm` | B **com `data`** (o front lê `data.tem_pendencias` sem olhar `success`) | Itens não estornados com NCM vazio, fora de `ncm_codes`, inativo ou fora da vigência hoje (fuso de São Paulo). `n_codigoproduto` = código do produto, `str_codigoproduto` = snapshot do item, `n_totalitem` = total líquido. |
| `POST /nfce/validar-ncm-cadastro` | `{ success:false, statusCode, status, msgErro, msg }` | NCM inexistente não é erro: `success:true`, `existe_no_cadastro:false`, `ativo:false`. Extinto: `ativo:false`, `vigencia_fim` e mensagem "fora de vigência desde dd/mm/aaaa". |
| `POST /nfce/corrigir-ncm` | `{ …, msgErro, erro, data? }` | **Desde a 0005:** atualiza **só** `sale_items.ncm` (snapshot), item a item, numa transação; o cadastro é de `public` (ERP) e não é tocado. Sucesso traz em `msgErro` o aviso para corrigir o cadastro no ERP. Erro de um item (NCM inválido/fora de vigência, sem venda informada, item de outro produto, venda cancelada, venda com NFC-e já emitida) vai em `data.erros[]` e não impede os outros. Nenhum atualizado → 400 com `data`. |
| `POST /nfce/emitir` | `{ …, msgErro, erro }` | Ver "Emissão" abaixo. |
| `POST /nfce/imprimir` | `{ …, msgErro, erro }` | DANFE NFC-e em texto pela porta `IMPRESSORA`. `resumida` → resumido (sem itens); `completa` e `nenhuma` → completo (ver desvios). `email` → 400. Sem nota autorizada/cancelada → 404. Grava `print_mode`. |
| `POST /nfce/cancelar` | `{ …, msgErro, error }` (**`error`**) | Justificativa 15–255 (já no contrato; o domínio revalida sem contar espaços repetidos), prazo de **30 min** da autorização, certificado válido. Evento 110111 pelo `EmissorFiscal`; grava `cancelled_at`, `cancel_reason`, `cancel_protocol`, `cancel_xml`, `cstat 135`, operador. Já cancelada → 409; sem nota → 404; fora do prazo → 409 (a nota continua autorizada). Não estorna a venda (o front legado também não). |
| `POST /impressao/cupom` | Família A `{ success:false, erro }` | Cupom NÃO fiscal da comanda pela `IMPRESSORA`, no terminal da sessão. Resposta `{ success:true }`. Declarada no legado e nunca chamada. |

## Emissão (`/nfce/emitir`)

Numa transação, com a venda travada (`select … for update`):

1. Venda inexistente → 404; cancelada → 409.
2. **Idempotência:** se já existe NFC-e `pending`/`authorized` da venda, devolve a mesma (mesmo
   `numero_nfe`, `msg` exata), sem emitir nem imprimir de novo. Duas chamadas simultâneas: a segunda
   espera a trava e devolve a da primeira (testado). O índice parcial `nfce_documents_one_valid_per_sale_idx`
   é a segunda barreira.
3. `VendaService.finalizar(tx, …)` (API-2): fecha a venda aberta e paga, ou devolve `jaEstavaFechada`
   (decisoes.md item 1). Pagamento insuficiente → o 409 dele, reembalado no envelope da rota.
4. `VendaLeituraService.obterParaFiscal(tx, …)`.
5. NCM pendente → 400 (e a transação desfaz a finalização). Certificado vencido → 403.
6. Totais em centavos (`domain/calculos-fiscais.ts`): vProd = `totalCentavos` do item (bruto),
   vDesc = desconto rateado do item, vOutro = acréscimo rateado do item (`surchargeCentavos`, quando vem;
   senão rateia o da venda), vFrete = frete da venda rateado pelo vProd (maior resto, sem perder centavo).
   vNF tem de bater com o total líquido da venda e pagamentos − troco ≥ vNF, senão 409.
7. **ICMS:** CST 00, base = valor líquido do item, alíquota **18%** (interna de SP), arredondado por item.
8. Número: `insert … on conflict do update set last_number = last_number + 1 returning` em
   `nfce_number_sequences` (loja, 65, série do terminal da venda) — trava a linha; cria a sequência se faltar.
9. `EmissorFiscal.emitir(…)` → grava `nfce_documents` (`authorized` ou `rejected`).
10. Depois do commit: `completa`/`resumida` imprimem o DANFE; `email`/`nenhuma` não. Falha da impressora
    não desfaz a nota: `msg` vira "NFC-e emitida com sucesso. Não foi possível imprimir o DANFE; …" (o front
    só compara a `msg` exata quando `tipo_impressao === "nenhuma"`, caso em que não há impressão).

Resposta: `msg = "NFC-e emitida com sucesso."`, `tipo_impressao` (com `"sem"` já convertido em `"nenhuma"`),
`documento` (só dígitos, ou ""), `numero_nfe` (string), `icms_total_nota` string com vírgula ("5,72").

Destinatário: `documento` validado (CPF/CNPJ com DV; inválido → 400), `nome_cliente`, `email`, endereço de
entrega quando `incluir_endereco_entrega` (o município só vai para `delivery_city_code` se o código IBGE
existir em `pdv.cities`).

## Porta `EmissorFiscal` e adaptador simulado

`domain/emissor-fiscal.ts` (token `EMISSOR_FISCAL`, exportado pelo `NfceModule`): `emitir(NfceParaEmitir)` e
`cancelar(PedidoCancelamento)`. O adaptador padrão é `infrastructure/emissor-fiscal-simulado.ts`:

- **Chave de acesso** de 44 dígitos: cUF(35) + AAMM (fuso SP) + CNPJ + 65 + série + nNF + tpEmis 1 + cNF +
  DV módulo 11 (`domain/chave-acesso.ts`, testado contra o exemplo do Manual de Integração). cNF sorteado,
  diferente do nNF e sem sequências triviais.
- **Protocolo** fictício de 15 dígitos (1 + cUF + AA + 10 dígitos), `cStat 100`, `xMotivo` marcado "(SIMULADO)".
- **XML** `nfeProc` 4.00 mínimo: `ide` (tpAmb **2**, tpImp 4, dhEmi -03:00), `emit` (CRT 3), `dest`, `det` com
  ICMS00 e PIS/COFINS NT, `ICMSTot`, `pag`/`vTroco`, `infAdic` "EMISSOR SIMULADO – SEM VALOR FISCAL",
  `infNFeSupl` e `protNFe`. O 1º item leva o xProd de homologação exigido pela SEFAZ. **Sem assinatura.**
- Sempre `environment = 'homologation'` e `is_simulated = true`, qualquer que seja o ambiente da loja.
- Cancelamento: `procEventoNFe` 110111 com `cStat 135` e protocolo fictício.

## Porta `Impressora` (dono API-3)

`modules/impressao/domain/impressora.ts` (token `IMPRESSORA`, exportado pelo `ImpressaoModule`, contrato
inalterado). Adaptador `ImpressoraSimulada`: grava `apps/api/var/impressoes/<AAAA-MM-DDTHH-mm-ss-SSS>-<terminal>-<titulo>.txt`
(cria a pasta; não sobrescreve — acrescenta `-1`, `-2`…) e loga o caminho. `var/` está no `.gitignore` da raiz.
DANFE em 48 colunas (`domain/danfe.ts`).

## Desvios em relação ao legado

1. **Prazo de cancelamento de 30 minutos.** O legado não validava nada (o `.pas` era stub e o front não
   valida). Aplicado o prazo nacional da SEFAZ para NFC-e. Cancelamento extemporâneo (que algumas UFs aceitam
   até 24 h, com multa) não é suportado.
2. **`/nfce/imprimir` com `tipo_impressao: "nenhuma"` imprime o DANFE completo.** O front legado manda o tipo
   da emissão ("nenhuma") quando o operador clica em "Imprimir" no `NFCeSuccessDialog` (inventário 10.6).
   `email` → 400 (envio por e-mail não existe; o front legado também só mostra "em desenvolvimento").
3. **Certificado vencido com nota já emitida:** o `/nfce/verificar` devolve `ja_emitida:true` em vez do 403,
   para a reimpressão continuar possível. O cancelamento continua exigindo certificado válido.
4. **Terminal e série vêm da sessão de caixa da venda**, não do `cod_terminal`/`codigo_terminal`/`codigo_loja`
   do corpo (que são aceitos e ignorados). Evita emitir na série de outro caixa.
5. **ICMS fixo em CST 00 / 18%.** Não há regime tributário nem tributação por produto no schema (ver pendências).
6. Uma NFC-e rejeitada consome o número e fica gravada como `rejected` (histórico); a venda fica fechada.

## Pendências para um emissor real (ACBr / SEFAZ, certificado A1)

- **Adaptador real** de `EmissorFiscal`: ACBrLib (NFe) por FFI/serviço local, ou integração direta com os
  web services da SEFAZ-SP (NFeAutorizacao4 síncrono, NFeRecepcaoEvento4). Troca só o `useFactory` de
  `EMISSOR_FISCAL` em `nfce.module.ts`.
- **Certificado A1:** guardar o `.pfx` e a senha cifrados (hoje `store_certificates` só tem metadados), ler a
  validade do próprio certificado, assinar o XML (XMLDSig RSA-SHA1/C14N) e usar TLS mútuo.
- **CSC/ID token** da loja para o QR Code v2 (hash SHA-1) e a tabela oficial de URLs de consulta por UF
  (hoje só SP; demais UFs com URL genérica).
- **Tributação:** CRT da loja (Simples → CSOSN 102/500), CST/CSOSN, alíquota, FCP, CEST e CBS/IBS por produto;
  PIS/COFINS reais; Lei 12.741 (tributos aproximados).
- **Fluxo assíncrono e contingência:** gravar `pending` e commitar **antes** de chamar a SEFAZ, consultar o
  recibo em reenvio (hoje o simulado autoriza dentro da transação), contingência offline (tpEmis 9) e
  inutilização de números rejeitados/pulados.
- **Envio por e-mail** do DANFE/XML (`tipo_impressao: "email"`) e guarda dos XMLs autorizados (5 anos).
- Impressora real ESC/POS (TCP 9100) com QR Code gráfico, no lugar do arquivo texto.

## Testes

`npx vitest run src/modules/nfce src/modules/impressao` (84 testes):

- Domínio puro: chave/DV (exemplo do manual, adulteração, cNF), rateio e ICMS, conferência de pagamento,
  formatação com vírgula, justificativa, prazo, certificado, vigência do NCM, CPF/CNPJ, fuso de SP, tempo
  desde a emissão, DANFE completo/resumido, cupom da comanda.
- Adaptadores: emissor simulado (chave, protocolo, XML), impressora simulada (pasta temporária).
- Serviços contra o `easypdv_test`: lojas próprias **3900** (certificado até 2099) e **3901** (certificado
  vencido), terminais **301–303** e produtos **39001–39006**, criados por SQL em `nfce/test/fixtures-nfce.ts`.
  `VendaService`/`VendaLeituraService` entram por dublês no construtor, e um teste usa os **serviços reais do
  API-2** (contrato conferido).
- Controllers: entrada inválida → 400 no envelope de cada rota e reembalagem de erro de outro módulo.
