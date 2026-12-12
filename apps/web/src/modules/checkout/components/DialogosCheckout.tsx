"use client";

import { CartaoPOSDialog } from "@/modules/cartao-pos/components/CartaoPOSDialog";
import { CupomEspecialDialog } from "@/modules/cupom-especial/components/CupomEspecialDialog";
import { DeliveryDialog } from "@/modules/delivery/components/DeliveryDialog";
import { EmitirNFCeDialog } from "@/modules/nfce/components/EmitirNFCeDialog";
import { NFCeJaEmitidaDialog } from "@/modules/nfce/components/NFCeJaEmitidaDialog";
import { NFCeSuccessDialog } from "@/modules/nfce/components/NFCeSuccessDialog";
import { ValidarNCMDialog } from "@/modules/nfce/components/ValidarNCMDialog";
import { AddPaymentModal } from "@/modules/pagamentos/components/AddPaymentModal";
import { EditPaymentDialog } from "@/modules/pagamentos/components/EditPaymentDialog";
import type { ResumoPagamentos } from "@/modules/pagamentos/lib/centavos";
import { capitalizarPalavras } from "@/modules/pagamentos/lib/formas";
import { ParcelamentoDialog } from "@/modules/parcelamento/components/ParcelamentoDialog";
import { CancelarTEFDialog } from "@/modules/tef/components/CancelarTEFDialog";
import { CartaoTEFDialog } from "@/modules/tef/components/CartaoTEFDialog";
import { paraReais } from "@/modules/pagamentos/lib/centavos";
import type { useAdicionarPagamento } from "../hooks/use-adicionar-pagamento";
import type { useFluxoNFCe } from "../hooks/use-fluxo-nfce";
import type { useRemoverEditarPagamento } from "../hooks/use-remover-editar-pagamento";
import type { useRoteadorFormaPagamento } from "../hooks/use-roteador-forma-pagamento";
import { iconeDaForma } from "./PainelFormasPagamento";

interface DialogosCheckoutProps {
  nControleCaixa: number;
  nCodigoCupom: number;
  cliente: { codigo: string; nome: string };
  resumo: ResumoPagamentos;
  roteador: ReturnType<typeof useRoteadorFormaPagamento>;
  pagamento: ReturnType<typeof useAdicionarPagamento>;
  edicao: ReturnType<typeof useRemoverEditarPagamento>;
  nfce: ReturnType<typeof useFluxoNFCe>;
  /** TEF gravado pelo próprio diálogo do WEB-3: só recarregar a lista. */
  aoRegistrarTEF: () => void;
}

/** Monta os diálogos do Checkout conforme a forma escolhida e a etapa da NFC-e. */
export function DialogosCheckout({ nControleCaixa, nCodigoCupom, cliente, resumo, roteador, pagamento, edicao, nfce, aoRegistrarTEF }: DialogosCheckoutProps) {
  const d = roteador.dialogo;
  const forma = d?.forma;
  const aberto = (rota: string) => d?.rota === rota;
  const aoMudar = (v: boolean) => !v && roteador.fechar();
  const fecharSe = (ok: boolean): void => {
    if (ok) roteador.fechar();
  };
  const { restanteCentavos, totalCentavos } = resumo;

  return (
    <>
      {forma && aberto("valor") && (
        <AddPaymentModal
          open
          onOpenChange={aoMudar}
          titulo={`${capitalizarPalavras(forma.descricao)} (${forma.codigoFormaPagto})`}
          icone={iconeDaForma(forma)}
          valorInicialCentavos={restanteCentavos}
          restanteCentavos={restanteCentavos}
          permitirTroco={forma.permitir_troco}
          processando={pagamento.processando}
          onConfirmar={async (valorCentavos) => fecharSe(await pagamento.adicionar({ forma, valorCentavos }))}
        />
      )}
      {forma && aberto("cupom-especial") && (
        <CupomEspecialDialog
          open
          onOpenChange={aoMudar}
          forma={forma}
          valorInicialCentavos={restanteCentavos}
          restanteCentavos={restanteCentavos}
          processando={pagamento.processando}
          onConfirmar={async ({ valor, formaFiscal }) =>
            fecharSe(
              await pagamento.adicionar({
                forma,
                valorCentavos: Math.round(valor * 100),
                // Correção do legado: código e descrição do cupom especial agora chegam à API (decisoes.md item 6).
                extras: { base: { FormaPagtoCupomEspecial: Number.parseInt(formaFiscal.codigo, 10) || 0, CupomEspecialCodigo: formaFiscal.codigo, CupomEspecialDescricao: formaFiscal.descricao } },
                descricaoToast: `Cupom especial (${formaFiscal.descricao})`,
              }),
            )
          }
        />
      )}
      {forma && aberto("delivery") && (
        <DeliveryDialog
          open
          onOpenChange={aoMudar}
          forma={forma}
          valorInicialCentavos={restanteCentavos}
          restanteCentavos={restanteCentavos}
          processando={pagamento.processando}
          onConfirmar={async ({ valor, delivery }) => fecharSe(await pagamento.adicionar({ forma, valorCentavos: Math.round(valor * 100), extras: { delivery } }))}
        />
      )}
      {forma && aberto("cartao-pos") && (
        <CartaoPOSDialog
          open
          onOpenChange={aoMudar}
          forma={forma}
          restanteCentavos={restanteCentavos}
          totalCentavos={totalCentavos}
          processando={pagamento.processando}
          onConfirmar={async ({ valor, parcelas, tef, descricao }) =>
            fecharSe(await pagamento.adicionar({ forma, valorCentavos: Math.round(valor * 100), extras: { tef, parcelamento: { FoiInformado: false, Parcelas: parcelas, PrazoDias: 0 } }, descricaoToast: `Cartão ${descricao}` }))
          }
        />
      )}
      {forma && aberto("parcelamento") && (
        <ParcelamentoDialog
          open
          onOpenChange={aoMudar}
          forma={forma}
          restanteCentavos={restanteCentavos}
          totalCentavos={totalCentavos}
          dadosPrazo={roteador.dadosPrazo}
          cliente={cliente}
          nControleCaixa={nControleCaixa}
          nCodigoCupom={nCodigoCupom}
          processando={pagamento.processando}
          onConfirmar={async ({ valor, parcelamento, banco, cheque, idLiberacao }) =>
            fecharSe(await pagamento.adicionar({ forma, valorCentavos: Math.round(valor * 100), extras: { parcelamento, banco, cheque, id_liberacao: idLiberacao } }))
          }
        />
      )}
      <CartaoTEFDialog
        open={aberto("cartao-tef")}
        onOpenChange={aoMudar}
        valorRestante={paraReais(restanteCentavos)}
        valorTotalVenda={paraReais(totalCentavos)}
        permitirTroco={forma?.permitir_troco}
        onPagamentoRegistrado={() => {
          roteador.fechar();
          aoRegistrarTEF();
        }}
      />
      <CancelarTEFDialog
        open={!!edicao.cancelandoTEF}
        onOpenChange={(v) => !v && edicao.fecharCancelamentoTEF()}
        transacao={edicao.cancelandoTEF}
        n_controlecaixa={nControleCaixa}
        n_codigocupom={nCodigoCupom}
        // A API já tirou o pagamento da venda ao gravar o cancelamento: só recarrega.
        onCancelado={() => void edicao.aoCancelarTEF()}
      />
      <EditPaymentDialog open={!!edicao.editando} onOpenChange={(v) => !v && edicao.fecharEdicao()} pagamento={edicao.editando} salvando={edicao.salvando} onSalvar={edicao.salvarEdicao} />
      {edicao.dialogoLiberacao}

      <ValidarNCMDialog open={nfce.etapa === "validar-ncm"} onOpenChange={(v) => !v && nfce.interromper()} pendencias={nfce.pendencias} onCorrigido={nfce.seguirParaEmissao} onProsseguir={nfce.seguirParaEmissao} />
      <EmitirNFCeDialog open={nfce.etapa === "emitir"} onOpenChange={(v) => !v && nfce.interromper()} alertaCertificado={nfce.alertaCertificado} emitindo={nfce.emitindo} onEmitir={nfce.emitir} onConcluirSemNota={nfce.fim} />
      <NFCeSuccessDialog open={nfce.etapa === "sucesso"} onOpenChange={(v) => !v && nfce.fim()} dados={nfce.emitida} imprimindo={nfce.imprimindo} onImprimir={nfce.imprimirEmitida} />
      <NFCeJaEmitidaDialog open={nfce.etapa === "ja-emitida"} onOpenChange={(v) => !v && nfce.fim()} dados={nfce.jaEmitida} onImprimir={nfce.imprimirJaEmitida} onCancelar={nfce.cancelarJaEmitida} />
    </>
  );
}
