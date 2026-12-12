"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { Truck } from "lucide-react";
import type { BlocoDeliveryAdd, FormaPagamento } from "@/modules/pagamentos/api/tipos";
import { useValorCentavos } from "@/modules/pagamentos/hooks/use-valor-centavos";
import { paraReais, trocoNaoPermitido } from "@/modules/pagamentos/lib/centavos";
import { capitalizarPalavras } from "@/modules/pagamentos/lib/formas";
import { useLoja } from "@/modules/loja/hooks/use-loja";
import { formatCentavos } from "@/shared/format";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";
import { useDeliveryCliente } from "../hooks/use-delivery-cliente";
import { useDeliveryWizard } from "../hooks/use-delivery-wizard";
import { useMotoboys } from "../hooks/use-motoboys";
import { ENTREGA_VAZIA, camposEnderecoFaltando, erroEntrega, montarBlocoDelivery, telefoneValido, type EntregaDelivery } from "../lib/delivery";
import { DeliveryResumo, DeliveryStepper } from "./DeliveryStepper";
import { StepEndereco } from "./StepEndereco";
import { StepEntrega } from "./StepEntrega";
import { StepObservacao } from "./StepObservacao";
import { StepSelecaoCliente } from "./StepSelecaoCliente";
import { StepTelefone } from "./StepTelefone";
import { StepValor } from "./StepValor";

// CONTRATO INTERNO DO WEB-2 (Checkout → Delivery). Quebra de telas.md §3.2.
export interface DeliveryConfirmacao {
  /** Valor do pagamento, em reais. */
  valor: number;
  /** Bloco `delivery` do `/venda/formapagto/add`, com `FoiInformado: true`. */
  delivery: BlocoDeliveryAdd;
}

export interface DeliveryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  forma: FormaPagamento;
  /** Valor pré-preenchido (o restante). */
  valorInicialCentavos: number;
  restanteCentavos: number;
  processando?: boolean;
  /** O Checkout valida o troco, grava e fecha o diálogo no sucesso. */
  onConfirmar: (dados: DeliveryConfirmacao) => void | Promise<void>;
}

/** Wizard Valor → Telefone → (Cliente) → Endereço → Entrega → Observação (porta do DeliveryDialog legado). */
export function DeliveryDialog({ open, onOpenChange, forma, valorInicialCentavos, restanteCentavos, processando, onConfirmar }: DeliveryDialogProps) {
  const valor = useValorCentavos(valorInicialCentavos, open);
  const wizard = useDeliveryWizard(open);
  const cliente = useDeliveryCliente(open);
  const motoboys = useMotoboys(open);
  const { data: loja } = useLoja();
  const [entrega, setEntrega] = useState<EntregaDelivery>(ENTREGA_VAZIA);
  const [observacao, setObservacao] = useState("");

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicia a cada abertura
      setEntrega(ENTREGA_VAZIA);
      setObservacao("");
    }
  }, [open]);

  const valorBloqueado = valor.centavos <= 0 || trocoNaoPermitido(valor.centavos, restanteCentavos, forma.permitir_troco);

  const buscarCliente = async () => {
    if (!telefoneValido(cliente.telefone)) {
      toast.error("Telefone inválido", { description: "Digite um telefone válido com DDD" });
      return;
    }
    try {
      const r = await cliente.buscar();
      if (r.tipo === "nenhum") toast.info("Nenhum cliente encontrado", { description: "Preencha os dados do cliente manualmente" });
      if (r.tipo === "um") toast.success("Cliente encontrado", { description: r.nome });
      wizard.sairDoTelefone(r.tipo === "varios");
    } catch (e) {
      toast.error("Erro ao buscar cliente", { description: e instanceof Error ? e.message : "Tente novamente" });
    }
  };

  const avancarEndereco = () => {
    const faltando = camposEnderecoFaltando(cliente.endereco);
    if (faltando.length) {
      toast.error("Campos obrigatórios", { description: `Preencha: ${faltando.join(", ")}` });
      return;
    }
    wizard.avancar();
  };

  const avancarEntrega = () => {
    const erro = erroEntrega(valor.centavos, entrega);
    if (erro) {
      toast.error("Valor insuficiente", { description: erro });
      return;
    }
    wizard.avancar();
  };

  const confirmar = () => {
    if (processando) return;
    if (!telefoneValido(cliente.telefone)) {
      toast.error("Telefone é obrigatório");
      return;
    }
    const delivery = montarBlocoDelivery({
      valorCentavos: valor.centavos,
      telefone: cliente.telefone,
      endereco: cliente.endereco,
      status: cliente.status,
      entrega,
      observacao,
      codigoLoja: loja?.codigoLoja ?? 0,
    });
    void onConfirmar({ valor: paraReais(valor.centavos), delivery });
  };

  // Teclado físico do passo Valor (os outros passos tratam o próprio teclado).
  const onKeyDown = (e: KeyboardEvent) => {
    if (wizard.passo !== "valor") return;
    if (valor.tratarTecla(e)) return;
    if (e.key === "Enter" && !valorBloqueado) {
      e.preventDefault();
      wizard.avancar();
    }
  };

  const nomeMotoboy = motoboys.data?.find((m) => m.codigo === entrega.motoboy)?.nome;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-3xl gap-0 overflow-hidden border-border bg-card p-0"
        onKeyDown={onKeyDown}
        onEscapeKeyDown={(e) => {
          // Esc volta um passo; no primeiro, fecha (o legado sempre fechava e perdia o preenchido).
          if (wizard.indice > 0) {
            e.preventDefault();
            wizard.voltar();
          }
        }}
      >
        <div className="flex items-start justify-between border-b border-border bg-gradient-to-r from-primary/10 to-transparent px-6 pb-4 pt-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/15">
              <Truck className="h-6 w-6 text-primary" />
            </div>
            <div>
              <DialogTitle className="font-heading text-xl">{capitalizarPalavras(forma.descricao)}</DialogTitle>
              <DialogDescription>Pagamento com entrega</DialogDescription>
            </div>
          </div>
          <div className="pr-6 text-right">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Valor a receber</div>
            <div className="font-heading text-3xl font-bold text-warning">R$ {formatCentavos(restanteCentavos)}</div>
          </div>
        </div>

        <div className="space-y-4 p-6">
          <DeliveryStepper passos={wizard.passos} indice={wizard.indice} />
          <DeliveryResumo
            passoIndice={wizard.indice}
            passos={wizard.passos}
            valorCentavos={valor.centavos}
            telefone={cliente.telefone}
            endereco={cliente.endereco}
            entrega={entrega}
            nomeMotoboy={nomeMotoboy}
          />
          {wizard.passo === "valor" && (
            <StepValor
              valorCentavos={valor.centavos}
              tocado={valor.tocado}
              restanteCentavos={restanteCentavos}
              permitirTroco={forma.permitir_troco}
              onTecla={valor.digitar}
              onApagar={valor.apagar}
              onLimpar={valor.limpar}
              onAvancar={wizard.avancar}
            />
          )}
          {wizard.passo === "telefone" && (
            <StepTelefone telefone={cliente.telefone} onTelefone={cliente.setTelefone} buscando={cliente.buscando} onBuscar={() => void buscarCliente()} onVoltar={wizard.voltar} />
          )}
          {wizard.passo === "cliente" && (
            <StepSelecaoCliente
              clientes={cliente.clientes}
              onSelecionar={(c) => {
                cliente.selecionar(c);
                toast.success("Cliente selecionado", { description: c.nome });
                wizard.avancar();
              }}
              onNenhum={() => {
                cliente.inserirNovo();
                toast.info("Preencha os dados manualmente");
                wizard.avancar();
              }}
              onVoltar={wizard.voltar}
            />
          )}
          {wizard.passo === "endereco" && (
            <StepEndereco
              endereco={cliente.endereco}
              status={cliente.status}
              onCampo={cliente.atualizar}
              onInserirNovo={cliente.inserirNovo}
              onOutroEndereco={cliente.outroEndereco}
              onEditar={cliente.editar}
              onVoltar={wizard.voltar}
              onAvancar={avancarEndereco}
            />
          )}
          {wizard.passo === "entrega" && (
            <StepEntrega
              valorCentavos={valor.centavos}
              entrega={entrega}
              onEntrega={setEntrega}
              motoboys={motoboys.data ?? []}
              carregandoMotoboys={motoboys.isLoading}
              onVoltar={wizard.voltar}
              onAvancar={avancarEntrega}
            />
          )}
          {wizard.passo === "observacao" && (
            <StepObservacao observacao={observacao} onObservacao={setObservacao} processando={processando} onVoltar={wizard.voltar} onConfirmar={confirmar} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
