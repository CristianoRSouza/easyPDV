"use client";

// CONTRATO DE INTEGRAÇÃO (docs/web-integracao.md) — dono: WEB-3.
// Autocontido: ativa o pinpad, cobra no agente local (https://localhost:4090/v2) e grava no
// backend (POST /venda/tef/finalizar-transacao, idempotente por NSU). Ao terminar, avisa.
import { useCallback, useState, type KeyboardEvent } from "react";
import type { ChargeAgenteTef } from "@easypdv/shared";
import { ArrowLeft, ArrowRight, CreditCard, Loader2, RefreshCw, X } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent } from "@/shared/ui/primitives/dialog";
import { formatReais } from "@/shared/format";
import { useCobrancaTEF } from "../hooks/use-cobranca-tef";
import type { AcaoPendente } from "../hooks/use-tef-pendentes";
import { OPCOES_PAGAMENTO_TEF, opcaoParcelada } from "../lib/opcoes";
import { PendenteRegistroPanel } from "./cartao/PendenteRegistroPanel";
import { ResumoValoresTEF } from "./cartao/ResumoValoresTEF";
import { StepOpcaoTEF } from "./cartao/StepOpcaoTEF";
import { StepParcelasTEF } from "./cartao/StepParcelasTEF";
import { StepperTEF } from "./cartao/StepperTEF";
import { StepValorTEF } from "./cartao/StepValorTEF";
import { ConfirmarAcaoPendenteAlert } from "./ConfirmarAcaoPendenteAlert";
import { PendentesTable } from "./PendentesTable";
import { TEFDialogHeader } from "./TEFDialogHeader";
import { TEFStatusPanel } from "./TEFStatusPanel";

export interface CartaoTEFDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  valorRestante: number;
  valorTotalVenda: number;
  permitirTroco?: string;
  onPagamentoRegistrado: () => void;
}

/**
 * Porta do `CartaoTEFDialog.tsx` legado (valor → opção → parcelas → pinpad). Diferenças:
 * pendências do agente antes de cobrar, estado "aprovado no cartão, pendente de registro" e
 * trava contra cobrança dupla (ver `useCobrancaTEF` e docs/web-tef.md).
 */
export function CartaoTEFDialog({ open, onOpenChange, valorRestante, valorTotalVenda, permitirTroco = "S", onPagamentoRegistrado }: CartaoTEFDialogProps) {
  const fechar = useCallback(() => onOpenChange(false), [onOpenChange]);
  const c = useCobrancaTEF({ open, valorRestante, permitirTroco, onPagamentoRegistrado, fechar });
  const { pinpad, fase } = c;
  const [acao, setAcao] = useState<{ tipo: AcaoPendente; transacao: ChargeAgenteTef } | null>(null);
  const confirmarAcao = () => {
    if (!acao) return;
    const { tipo, transacao } = acao;
    setAcao(null);
    void (tipo === "confirmar" ? c.pendentes.confirmar(transacao) : c.pendentes.desfazer(transacao));
  };

  // Esc/overlay/X só fecham quando não há cobrança em andamento nem aprovação sem registro.
  const aoMudarAbertura = (aberto: boolean) => {
    if (!aberto && !c.podeFechar) return;
    onOpenChange(aberto);
  };

  const passo = fase === "valor" ? 1 : fase === "opcao" ? 2 : fase === "parcelas" ? 3 : null;
  const totalPassos = opcaoParcelada(c.opcao) ? 3 : 2;
  const emProcesso = fase === "processando" || fase === "registrando" || fase === "desfazendo";

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && !c.podeFechar) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.target instanceof HTMLInputElement) return;
    if (fase === "valor") {
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        c.digitar(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        c.apagar();
      } else if (e.key === "Delete") {
        e.preventDefault();
        c.limpar();
      } else if (e.key === "Enter") {
        e.preventDefault();
        c.confirmarValor();
      }
    } else if (fase === "opcao") {
      const atual = c.opcao ? OPCOES_PAGAMENTO_TEF.findIndex((o) => o.id === c.opcao) : -1;
      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        c.setOpcao(OPCOES_PAGAMENTO_TEF[Math.min(atual + 1, OPCOES_PAGAMENTO_TEF.length - 1)]!.id);
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        c.setOpcao(OPCOES_PAGAMENTO_TEF[Math.max((atual < 0 ? 1 : atual) - 1, 0)]!.id);
      } else if (/^[1-4]$/.test(e.key)) {
        e.preventDefault();
        c.setOpcao(e.key as "1" | "2" | "3" | "4");
      } else if (e.key === "Enter") {
        e.preventDefault();
        c.continuarOpcao();
      }
    } else if (fase === "parcelas") {
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        c.digitarParcela(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        c.apagarParcela();
      } else if (e.key === "Enter") {
        e.preventDefault();
        c.continuarParcelas();
      }
    } else if (e.key === "Enter") {
      // Em processamento/pendências, Enter não dispara nada (evita cobrança acidental).
      e.preventDefault();
    }
  };

  const finalizaNesteBotao = fase === "parcelas" || (fase === "opcao" && (c.opcao === "1" || c.opcao === "2"));

  return (
    <Dialog open={open} onOpenChange={aoMudarAbertura}>
      <DialogContent
        hideClose={!c.podeFechar}
        className="max-w-3xl gap-0 overflow-hidden border-border bg-card p-0"
        onKeyDown={onKeyDown}
        onInteractOutside={(e) => !c.podeFechar && e.preventDefault()}
      >
        <TEFDialogHeader icone={CreditCard} titulo={pinpad.titulo} subtitulo="Pagamento via cartão">
          <div className="pr-6 text-right">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Valor da transação TEF</div>
            <div className="font-heading text-4xl font-bold text-destructive">R$ {formatReais(valorRestante)}</div>
            {valorTotalVenda > 0 && <div className="text-xs text-muted-foreground">Total da venda: R$ {formatReais(valorTotalVenda)}</div>}
          </div>
        </TEFDialogHeader>

        <div className="space-y-4 p-6">
          {passo && <StepperTEF passo={passo} total={totalPassos} />}

          <ResumoValoresTEF
            valorCentavos={c.valorCentavos}
            transacionadoCentavos={c.transacionadoCentavos}
            pendenteCentavos={c.pendenteCentavos}
            trocoCentavos={c.trocoCentavos}
          />

          <TEFStatusPanel
            painel={pinpad.painel}
            onReconectar={!emProcesso && !c.ocupado ? () => void pinpad.conectar() : undefined}
            reconectando={pinpad.conectando}
          />

          {fase === "pendente-registro" && c.registro && (
            <PendenteRegistroPanel
              registro={c.registro}
              motivo={c.erroRegistro}
              ocupado={c.ocupado}
              pinpadConectado={pinpad.conectado}
              onTentarDeNovo={() => void c.tentarRegistrarDeNovo()}
              onDesfazer={() => void c.desfazer()}
              onResolverDepois={c.resolverDepois}
            />
          )}

          {fase === "pendentes" && (
            <div className="space-y-3 rounded-xl border border-warning/40 bg-warning/5 p-4" data-testid="pendentes-antes-cobranca">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm">
                  <strong className="text-warning">Há transações pendentes no pinpad.</strong> Confirme (o cliente é cobrado) ou desfaça (o valor é estornado) antes de uma nova cobrança.
                </p>
                <Button type="button" size="sm" variant="outline" disabled={c.pendentes.ocupado || c.pendentes.carregando} onClick={() => void c.verificarPendentes()}>
                  <RefreshCw className="mr-2 h-4 w-4" /> Atualizar
                </Button>
              </div>
              <PendentesTable
                pendentes={c.pendentes.pendentes}
                desabilitado={c.pendentes.ocupado}
                onConfirmar={(t) => setAcao({ tipo: "confirmar", transacao: t })}
                onDesfazer={(t) => setAcao({ tipo: "desfazer", transacao: t })}
              />
            </div>
          )}

          {fase === "valor" && (
            <StepValorTEF
              valorCentavos={c.valorCentavos}
              trocoNaoPermitido={c.trocoNaoPermitido}
              onTecla={c.digitar}
              onApagar={c.apagar}
              onLimpar={c.limpar}
              onCancelar={fechar}
              onConfirmar={c.confirmarValor}
            />
          )}

          {(fase === "opcao" || (fase === "processando" && !opcaoParcelada(c.opcao))) && (
            <StepOpcaoTEF opcao={c.opcao} desabilitado={emProcesso} onSelecionar={c.setOpcao} />
          )}

          {(fase === "parcelas" || (fase === "processando" && opcaoParcelada(c.opcao))) && (
            <StepParcelasTEF
              opcao={c.opcao}
              parcelas={c.parcelas}
              valorReais={c.valorReais}
              desabilitado={emProcesso}
              onTecla={c.digitarParcela}
              onApagar={c.apagarParcela}
              onLimpar={c.limparParcelas}
            />
          )}

          {(fase === "opcao" || fase === "parcelas" || fase === "processando") && (
            <div className="flex justify-center gap-4 pt-2">
              <Button type="button" variant="outline" className="h-12 min-w-32" disabled={c.ocupado} onClick={c.voltar}>
                <ArrowLeft className="mr-2 h-4 w-4" /> Voltar
              </Button>
              <Button type="button" variant="outline" className="h-12 min-w-32 hover:bg-destructive/15 hover:text-destructive" disabled={c.ocupado} onClick={fechar}>
                <X className="mr-2 h-4 w-4" /> Cancelar
              </Button>
              <Button
                type="button"
                className="glow-success h-12 min-w-32 bg-success text-success-foreground hover:bg-success/90"
                disabled={c.ocupado || !pinpad.conectado || (fase === "opcao" && !c.opcao) || (fase === "parcelas" && c.numeroParcelas <= 0)}
                onClick={fase === "parcelas" ? c.continuarParcelas : c.continuarOpcao}
              >
                {c.ocupado ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ArrowRight className="mr-2 h-4 w-4" />}
                {finalizaNesteBotao || fase === "processando" ? "Finalizar" : "Continuar"}
              </Button>
            </div>
          )}

          {(fase === "registrando" || fase === "desfazendo") && (
            <div className="flex items-center justify-center gap-2 py-4 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              {fase === "registrando" ? "Registrando o pagamento na venda..." : "Desfazendo a transação no pinpad..."}
            </div>
          )}
        </div>
        <ConfirmarAcaoPendenteAlert acao={acao} onCancelar={() => setAcao(null)} onConfirmar={confirmarAcao} />
      </DialogContent>
    </Dialog>
  );
}
