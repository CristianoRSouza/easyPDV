"use client";

import { useCallback, useMemo } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useLoja } from "@/modules/loja/hooks/use-loja";
import { useSessao } from "@/modules/sessao/hooks/use-sessao";
import { useFormasPagamento } from "@/modules/pagamentos/hooks/use-formas-pagamento";
import { COD_FORMA, CLIENTE_CONSUMIDOR, completarFormasEspeciais, formaDoAtalho } from "@/modules/pagamentos/lib/formas";
import type { FormaPagamento } from "@/modules/pagamentos/api/tipos";
import { Button } from "@/shared/ui/primitives/button";
import { useAdicionarPagamento } from "../hooks/use-adicionar-pagamento";
import { useAtalhosCheckout } from "../hooks/use-atalhos-checkout";
import { useCheckoutPagamentos } from "../hooks/use-checkout-pagamentos";
import { useFecharVenda } from "../hooks/use-fechar-venda";
import { useFluxoNFCe } from "../hooks/use-fluxo-nfce";
import { useRemoverEditarPagamento } from "../hooks/use-remover-editar-pagamento";
import { useRoteadorFormaPagamento } from "../hooks/use-roteador-forma-pagamento";
import { DialogosCheckout } from "./DialogosCheckout";
import { ListaPagamentos } from "./ListaPagamentos";
import { PainelFormasPagamento } from "./PainelFormasPagamento";
import { PainelResumoVenda } from "./PainelResumoVenda";
import { RodapeCheckout } from "./RodapeCheckout";

// CONTRATO DE INTEGRAÇÃO (docs/web-integracao.md) — dono: WEB-2.
// Autocontido: lê a venda do useVenda() e busca itens/totais/pagamentos na API.
export interface CheckoutScreenProps {
  /** Volta para a tela de itens (F4/Esc no legado). */
  onVoltar: () => void;
  /** Venda finalizada (POST /venda/finalizar ok, NFC-e emitida ou dispensada): a frente limpa a tela. */
  onVendaConcluida: () => void;
  /** Abre a busca de cliente da frente de caixa (F9). */
  onBuscarCliente?: () => void;
}

/**
 * Tela de pagamento em 3 colunas (formas · resumo · pagamentos lançados) + rodapé. Porta do
 * `CheckoutScreen.tsx` legado, quebrada conforme telas.md §3.1.
 */
export function CheckoutScreen({ onVoltar, onVendaConcluida, onBuscarCliente }: CheckoutScreenProps) {
  const estado = useCheckoutPagamentos();
  const { vendaAberta, resumo, pagamentos, cliente } = estado;
  const ctrl = vendaAberta?.n_controlecaixa ?? 0;
  const cupom = vendaAberta?.n_codigocupom ?? 0;
  const { data: sessao } = useSessao();
  const { data: loja } = useLoja();
  const formasApi = useFormasPagamento();
  const formas = useMemo(() => completarFormasEspeciais(formasApi.data ?? []), [formasApi.data]);

  const pagamento = useAdicionarPagamento({
    nControleCaixa: ctrl,
    nCodigoCupom: cupom,
    restanteCentavos: resumo.restanteCentavos,
    recarregarPagamentos: estado.recarregarPagamentos,
    recarregarVenda: estado.recarregarVenda,
  });
  const edicao = useRemoverEditarPagamento({ nControleCaixa: ctrl, nCodigoCupom: cupom, pagamentos, recarregarPagamentos: estado.recarregarPagamentos, recarregarVenda: estado.recarregarVenda });

  const nfce = useFluxoNFCe({
    nControleCaixa: ctrl,
    nCodigoCupom: cupom,
    codigoLoja: loja?.codigoLoja ?? sessao?.codigoLoja ?? 0,
    codigoTerminal: sessao?.codigoTerminal ?? 0,
    onFim: onVendaConcluida,
  });
  const fechamento = useFecharVenda({ nControleCaixa: ctrl, nCodigoCupom: cupom, quitado: resumo.quitado && pagamentos.length > 0, aoFinalizar: () => void nfce.iniciar() });

  const bloqueado = fechamento.finalizada || pagamento.processando;
  const pagarRestanteDireto = useCallback((f: FormaPagamento) => void pagamento.adicionar({ forma: f, valorCentavos: resumo.restanteCentavos }), [pagamento, resumo.restanteCentavos]);
  const roteador = useRoteadorFormaPagamento({ codigoCliente: cliente?.codigo, restanteCentavos: resumo.restanteCentavos, bloqueado, onBuscarCliente, pagarRestanteDireto });

  const podeConfirmar = resumo.quitado && pagamentos.length > 0;
  const ocupado = fechamento.finalizando || nfce.etapa === "verificando" || nfce.emitindo;
  const selecionarCodigo = (codigo: number) => {
    const f = formaDoAtalho(formas, codigo);
    if (f) roteador.selecionar(f);
  };

  useAtalhosCheckout(!estado.carregando, {
    dinheiro: () => selecionarCodigo(COD_FORMA.DINHEIRO),
    cartaoPOS: () => selecionarCodigo(COD_FORMA.CARTAO_POS),
    cartaoTEF: () => selecionarCodigo(COD_FORMA.CARTAO_TEF),
    pix: () => selecionarCodigo(COD_FORMA.PIX),
    confirmar: () => podeConfirmar && !ocupado && void fechamento.confirmar(),
    voltar: () => !fechamento.finalizada && onVoltar(),
  });

  if (!vendaAberta) return <Aviso titulo="Nenhuma venda aberta" texto="Abra uma venda e adicione itens antes de ir ao pagamento." onVoltar={onVoltar} />;
  if (estado.carregando) {
    return (
      <div className="flex flex-1 items-center justify-center" aria-label="Carregando pagamento">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }
  if (estado.erro) return <Aviso titulo="Não foi possível carregar o pagamento" texto={estado.erro instanceof Error ? estado.erro.message : "Erro desconhecido."} onVoltar={onVoltar} onTentar={estado.tentarNovamente} />;
  if (estado.vendaNaoEncontrada) return <Aviso titulo="Venda não encontrada" texto="A venda não está mais aberta no servidor." onVoltar={onVoltar} />;

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-background">
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto grid h-full max-w-[1800px] grid-cols-12 gap-4 p-6 pt-4">
          <div className="col-span-12 flex min-h-0 lg:col-span-3">
            <PainelFormasPagamento formas={formas} restanteCentavos={resumo.restanteCentavos} desabilitado={bloqueado || roteador.consultandoPrazo} onSelecionar={roteador.selecionar} />
          </div>
          <div className="col-span-12 lg:col-span-4">
            <PainelResumoVenda cliente={cliente} resumo={resumo} podeVoltar={!fechamento.finalizada} onVoltar={onVoltar} onBuscarCliente={fechamento.finalizada ? undefined : onBuscarCliente} />
          </div>
          <div className="col-span-12 flex min-h-0 lg:col-span-5">
            <ListaPagamentos pagamentos={pagamentos} progresso={resumo.progresso} carregando={false} bloqueado={bloqueado} onEditar={edicao.editar} onExcluir={(p) => void edicao.excluir(p)} />
          </div>
        </div>
      </div>
      <RodapeCheckout
        podeConfirmar={podeConfirmar}
        finalizada={fechamento.finalizada}
        ocupado={ocupado}
        verificandoNfce={nfce.etapa === "verificando"}
        onConfirmar={() => void fechamento.confirmar()}
        onConcluirSemNota={nfce.fim}
      />
      <DialogosCheckout
        nControleCaixa={ctrl}
        nCodigoCupom={cupom}
        cliente={cliente ?? { codigo: CLIENTE_CONSUMIDOR, nome: "CONSUMIDOR" }}
        resumo={resumo}
        roteador={roteador}
        pagamento={pagamento}
        edicao={edicao}
        nfce={nfce}
        aoRegistrarTEF={() => void estado.recarregarPagamentos()}
      />
    </div>
  );
}

function Aviso({ titulo, texto, onVoltar, onTentar }: { titulo: string; texto: string; onVoltar: () => void; onTentar?: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <AlertTriangle className="h-10 w-10 text-warning" />
      <p className="font-heading text-lg font-semibold">{titulo}</p>
      <p className="max-w-md text-sm text-muted-foreground">{texto}</p>
      <div className="flex gap-2">
        <Button variant="outline" onClick={onVoltar}>
          Voltar
        </Button>
        {onTentar && <Button onClick={onTentar}>Tentar novamente</Button>}
      </div>
    </div>
  );
}
