"use client";

// CONTRATO DE INTEGRAÇÃO (docs/web-integracao.md) — dono: WEB-3.
// Registra no backend cada cancelamento, confirmação, desfazimento, reimpressão, carga de
// tabelas e desativação (POST /tef/eventos, decisoes.md item 7).
import { useEffect, useState, type KeyboardEvent } from "react";
import type { ChargeAgenteTef } from "@easypdv/shared";
import { ArrowLeft, CreditCard, Printer, RefreshCw, XOctagon } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent } from "@/shared/ui/primitives/dialog";
import { cn } from "@/shared/ui/cn";
import { useTEFAdmin } from "../hooks/use-tef-admin";
import type { AcaoPendente } from "../hooks/use-tef-pendentes";
import { OPCOES_ADMIN_TEF, TEFAdminMenu, type OpcaoAdminTEF } from "./admin/TEFAdminMenu";
import { ComprovanteViewerDialog } from "./ComprovanteViewerDialog";
import { ConfirmarAcaoPendenteAlert } from "./ConfirmarAcaoPendenteAlert";
import { NsuKeypadStep } from "./NsuKeypadStep";
import { PendentesTable } from "./PendentesTable";
import { TEFDialogHeader } from "./TEFDialogHeader";
import { TEFStatusPanel } from "./TEFStatusPanel";

export interface TEFAdminDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type Passo = "menu" | "reimpressao_nsu" | "cancelamento_nsu" | "pendentes_lista";

const SUBTITULO: Record<Passo, string> = {
  menu: "Administrativo TEF",
  reimpressao_nsu: "Reimpressão de Comprovante",
  cancelamento_nsu: "Cancelamento de Transação",
  pendentes_lista: "Transações Pendentes",
};

/** Volta ao menu depois de reimpressão/cancelamento bem-sucedidos (como o legado). */
const ESPERA_VOLTAR_MENU_MS = 2000;

/** Porta do `TEFAdminDialog.tsx` (1364 linhas), quebrado conforme telas.md §3.5. */
export function TEFAdminDialog({ open, onOpenChange }: TEFAdminDialogProps) {
  const adm = useTEFAdmin(open);
  const { pinpad, pendentes, porNsu } = adm;
  const [passo, setPasso] = useState<Passo>("menu");
  const [focada, setFocada] = useState(0);
  const [nsu, setNsu] = useState("");
  const [comprovante, setComprovante] = useState<ChargeAgenteTef | null>(null);
  const [acao, setAcao] = useState<{ tipo: AcaoPendente; transacao: ChargeAgenteTef } | null>(null);

  useEffect(() => {
    if (!open) return;
    /* eslint-disable react-hooks/set-state-in-effect -- reinício a cada abertura */
    setPasso("menu");
    setFocada(0);
    setNsu("");
    setComprovante(null);
    setAcao(null);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [open]);

  const voltarMenu = () => {
    setPasso("menu");
    setNsu("");
    pendentes.limpar();
  };

  const aoMudarAbertura = (aberto: boolean) => {
    if (!aberto && adm.ocupado) return;
    onOpenChange(aberto);
  };

  const escolher = (id: OpcaoAdminTEF) => {
    if (adm.ocupado) return;
    switch (id) {
      case "reimpressao":
        setNsu("");
        setPasso("reimpressao_nsu");
        break;
      case "cancelamento":
        setNsu("");
        setPasso("cancelamento_nsu");
        break;
      case "carga_tabelas":
        void adm.carregarTabelas();
        break;
      case "desativacao":
        void adm.desativar();
        break;
      case "pendentes":
        setPasso("pendentes_lista");
        void pendentes.listar();
        break;
    }
  };

  const depoisDeSucesso = (ok: boolean | undefined) => {
    if (ok) setTimeout(() => voltarMenu(), ESPERA_VOLTAR_MENU_MS);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      if (adm.ocupado) {
        e.preventDefault();
        e.stopPropagation();
      } else if (passo !== "menu") {
        e.preventDefault();
        e.stopPropagation();
        voltarMenu();
      }
      return;
    }
    if (passo !== "menu") return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocada((f) => Math.min(f + 1, OPCOES_ADMIN_TEF.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocada((f) => Math.max(f - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      escolher(OPCOES_ADMIN_TEF[focada]!.id);
    }
  };

  const confirmarAcao = () => {
    if (!acao) return;
    const { tipo, transacao } = acao;
    setAcao(null);
    void (tipo === "confirmar" ? pendentes.confirmar(transacao) : pendentes.desfazer(transacao));
  };

  const icone = passo === "reimpressao_nsu" ? Printer : passo === "cancelamento_nsu" ? XOctagon : CreditCard;

  return (
    <Dialog open={open} onOpenChange={aoMudarAbertura}>
      <DialogContent
        hideClose={adm.ocupado}
        className={cn("gap-0 overflow-hidden border-border bg-card p-0", passo === "pendentes_lista" ? "max-w-5xl" : "max-w-2xl")}
        onKeyDown={onKeyDown}
        onInteractOutside={(e) => adm.ocupado && e.preventDefault()}
      >
        <TEFDialogHeader
          icone={icone}
          titulo={pinpad.titulo}
          subtitulo={SUBTITULO[passo]}
          antes={
            passo !== "menu" ? (
              <Button type="button" variant="ghost" size="icon" onClick={voltarMenu} disabled={adm.ocupado} aria-label="Voltar ao menu">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            ) : null
          }
        />

        <div className="space-y-4 p-6">
          <TEFStatusPanel painel={pinpad.painel} onReconectar={!adm.ocupado ? () => void pinpad.conectar() : undefined} reconectando={pinpad.conectando} />

          {passo === "menu" && <TEFAdminMenu focada={focada} desabilitado={adm.ocupado || pinpad.conectando} onFocar={setFocada} onEscolher={escolher} />}

          {passo === "reimpressao_nsu" && (
            <NsuKeypadStep
              rotulo="NSU da transação a reimprimir"
              nsu={nsu}
              onChange={setNsu}
              onCancelar={voltarMenu}
              onConfirmar={() => void porNsu.reimprimirPorNsu(nsu).then(depoisDeSucesso)}
              textoConfirmar="Reimprimir"
              iconeConfirmar={Printer}
              ocupado={adm.ocupado}
            />
          )}

          {passo === "cancelamento_nsu" && (
            <NsuKeypadStep
              rotulo="NSU da transação a cancelar"
              nsu={nsu}
              onChange={setNsu}
              onCancelar={voltarMenu}
              onConfirmar={() => void porNsu.cancelarPorNsu(nsu).then(depoisDeSucesso)}
              textoConfirmar="Cancelar transação"
              iconeConfirmar={XOctagon}
              ocupado={adm.ocupado}
              destrutivo
            />
          )}

          {passo === "pendentes_lista" && (
            <div className="space-y-3">
              <div className="flex justify-end">
                <Button type="button" size="sm" variant="outline" disabled={adm.ocupado || pendentes.carregando} onClick={() => void pendentes.listar()}>
                  <RefreshCw className={cn("mr-2 h-4 w-4", pendentes.carregando && "animate-spin")} /> Atualizar
                </Button>
              </div>
              {pendentes.carregando && !pendentes.consultado ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Buscando transações pendentes...</p>
              ) : (
                <PendentesTable
                  pendentes={pendentes.pendentes}
                  desabilitado={adm.ocupado}
                  onConfirmar={(t) => setAcao({ tipo: "confirmar", transacao: t })}
                  onDesfazer={(t) => setAcao({ tipo: "desfazer", transacao: t })}
                  onVerComprovante={setComprovante}
                  onReimprimir={(t) => void pendentes.reimprimir(t)}
                />
              )}
            </div>
          )}
        </div>

        <ComprovanteViewerDialog transacao={comprovante} onFechar={() => setComprovante(null)} />
        <ConfirmarAcaoPendenteAlert acao={acao} onCancelar={() => setAcao(null)} onConfirmar={confirmarAcao} />
      </DialogContent>
    </Dialog>
  );
}
