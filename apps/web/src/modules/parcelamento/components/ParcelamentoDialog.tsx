"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { Calendar, Check } from "lucide-react";
import { BuscaClienteDialog } from "@/modules/cliente/components/BuscaClienteDialog";
import { SenhaLiberacaoDialog } from "@/modules/liberacao/components/SenhaLiberacaoDialog";
import type {
  BlocoBancoAdd,
  BlocoChequeAdd,
  BlocoParcelamentoAdd,
  DadosPrazo,
  FormaPagamento,
} from "@/modules/pagamentos/api/tipos";
import { ResumoValor } from "@/modules/pagamentos/components/PainelValor";
import { paraReais, trocoNaoPermitido } from "@/modules/pagamentos/lib/centavos";
import { capitalizarPalavras } from "@/modules/pagamentos/lib/formas";
import { formatCentavos } from "@/shared/format";
import { cn } from "@/shared/ui/cn";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";
import { useBancos, useContasEmpresa } from "../hooks/use-cadastros-parcelamento";
import { useContaCheque } from "../hooks/use-conta-cheque";
import { useLiberacaoCredito } from "../hooks/use-liberacao-credito";
import { useParcelamentoForm } from "../hooks/use-parcelamento-form";
import { ehCheque, montarConfirmacao, validarParcelamento } from "../lib/montar-confirmacao";
import { AlertaRestricaoCredito } from "./AlertaRestricaoCredito";
import { ChequeForm } from "./ChequeForm";
import { SelecionarContaBancariaDialog } from "./SelecionarContaBancariaDialog";
import { StepEntrada } from "./StepEntrada";
import { StepParcelas } from "./StepParcelas";
import { StepValor } from "./StepValor";

// CONTRATO INTERNO DO WEB-2 (Checkout → Parcelamento). Quebra de telas.md §3.3.
export interface ParcelamentoConfirmacao {
  /** Valor total do lançamento (entrada + parcelas), em reais. */
  valor: number;
  /** `FoiInformado: true`, com o `ManterMesmoDiaMes` escolhido (decisoes.md item 6). */
  parcelamento: BlocoParcelamentoAdd;
  /** Conta da empresa (`CodContaBancaria`) e, no cheque, banco/agência do cheque. */
  banco?: BlocoBancoAdd;
  /** Só nas formas 2 e 3. */
  cheque?: BlocoChequeAdd;
  /** Liberação de crédito por senha (decisoes.md item 8). */
  idLiberacao?: string;
}

export interface ParcelamentoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  forma: FormaPagamento;
  restanteCentavos: number;
  totalCentavos: number;
  /** Resultado do `/venda/formapagto/prazo` (null → defaults: prazo 28, 1 parcela, hoje). */
  dadosPrazo: DadosPrazo | null;
  cliente: { codigo: string; nome: string };
  nControleCaixa: number;
  nCodigoCupom: number;
  processando?: boolean;
  onConfirmar: (dados: ParcelamentoConfirmacao) => void | Promise<void>;
}

/**
 * Parcelamento automático (prazo, crediário, boleto, PIX, cheque, demais): Valor → Entrada →
 * Parcelas, com conta da empresa (forma 4), cheque (2/3) e verificação de crédito com liberação
 * por senha. Teclado: Enter avança, Esc volta um passo (no primeiro, fecha).
 */
export function ParcelamentoDialog(props: ParcelamentoDialogProps) {
  const { open, onOpenChange, forma, restanteCentavos, totalCentavos, dadosPrazo, cliente, processando, onConfirmar } = props;
  const codigoForma = forma.codigoFormaPagto;
  const cheque = ehCheque(codigoForma);
  const terceiro = codigoForma === 3;
  const contaObrigatoria = codigoForma === 4;
  const travado = dadosPrazo?.ativa_forma_cad === true;

  const form = useParcelamentoForm(open, restanteCentavos, dadosPrazo);
  const conta = useContaCheque(open);
  const contasEmpresa = useContasEmpresa(open && contaObrigatoria);
  const bancos = useBancos(open && cheque);
  const [buscaDono, setBuscaDono] = useState(false);
  const [mensagemSenha, setMensagemSenha] = useState("");
  const confirmarRef = useRef<HTMLButtonElement>(null);
  const numeroRef = useRef<HTMLInputElement>(null);
  const tentouCarregar = useRef(false);

  const aoAutorizar = useCallback(
    (idLiberacao?: string) => {
      void onConfirmar(montarConfirmacao({ codigoForma, estado: form.estado, cheque: cheque ? conta.estado : null, idLiberacao }));
    },
    [cheque, codigoForma, conta.estado, form.estado, onConfirmar],
  );
  const credito = useLiberacaoCredito({ nControleCaixa: props.nControleCaixa, nCodigoCupom: props.nCodigoCupom, onAutorizado: aoAutorizar });

  // Ao entrar no passo 3 do cheque, carrega as contas do cliente (forma 2) ou do dono (forma 3).
  const { passo } = form;
  const { carregar } = conta;
  const codigoDono = conta.dono?.codigo;
  useEffect(() => {
    if (!open || passo < 3) {
      tentouCarregar.current = false;
      return;
    }
    if (!cheque || tentouCarregar.current) return;
    tentouCarregar.current = true;
    const codigo = terceiro ? codigoDono : cliente.codigo;
    if (codigo) void carregar(codigo);
  }, [open, passo, cheque, terceiro, codigoDono, cliente.codigo, carregar]);

  const valorBloqueado = form.valor.centavos <= 0 || trocoNaoPermitido(form.valor.centavos, restanteCentavos, forma.permitir_troco);

  const confirmar = () => {
    if (processando || credito.verificando) return;
    const erro = validarParcelamento({ codigoForma, estado: form.estado, cheque: cheque ? conta.estado : null, restanteCentavos, permitirTroco: forma.permitir_troco });
    if (erro) {
      toast.error(erro.titulo, { description: erro.descricao });
      return;
    }
    void credito.verificar({
      codigoCliente: cliente.codigo,
      codigoForma,
      valor: paraReais(form.valor.centavos),
      qtdeParcelas: form.campos.qtdeParcelas,
      totalCompra: paraReais(totalCentavos),
    });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (form.passo !== 1) return;
    if (form.valor.tratarTecla(e)) return;
    if (e.key === "Enter" && !valorBloqueado) {
      e.preventDefault();
      form.setPasso(2);
    }
  };

  const codigoClienteContas = terceiro ? (conta.dono?.codigo ?? "") : cliente.codigo;

  return (
    <>
      <Dialog open={open} onOpenChange={(v) => !processando && onOpenChange(v)}>
        <DialogContent
          className="max-h-[92vh] max-w-5xl gap-0 overflow-hidden border-border bg-card p-0"
          onKeyDown={onKeyDown}
          onEscapeKeyDown={(e) => {
            if (processando || form.passo > 1) e.preventDefault();
            if (!processando && form.passo > 1) form.setPasso((form.passo - 1) as 1 | 2);
          }}
        >
          <div className="space-y-4 border-b border-border bg-gradient-to-r from-primary/10 to-transparent px-6 pb-4 pt-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/15">
                  <Calendar className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <DialogTitle className="font-heading text-xl">Parcelamento automático</DialogTitle>
                  <DialogDescription>
                    {capitalizarPalavras(forma.descricao)} ({codigoForma}) · Passo {form.passo} de 3
                  </DialogDescription>
                </div>
              </div>
              <div className="pr-6 text-right">
                <div className="text-xs uppercase tracking-wider text-muted-foreground">Valor a receber</div>
                <div className="font-heading text-3xl font-bold text-warning">R$ {formatCentavos(restanteCentavos)}</div>
                <div className="text-xs text-muted-foreground">Total da compra R$ {formatCentavos(totalCentavos)}</div>
              </div>
            </div>
            <Stepper passo={form.passo} />
          </div>

          <div className="space-y-4 overflow-y-auto p-6">
            <ResumoValor valorCentavos={form.valor.centavos} restanteCentavos={restanteCentavos} rotuloValor="Valor parcelamento" />
            {form.passo === 1 && <StepValor form={form} restanteCentavos={restanteCentavos} permitirTroco={forma.permitir_troco} onCancelar={() => onOpenChange(false)} />}
            {form.passo === 2 && <StepEntrada form={form} travado={travado} />}
            {form.passo === 3 && (
              <StepParcelas
                form={form}
                travado={travado}
                contaObrigatoria={contaObrigatoria}
                contasEmpresa={contasEmpresa.data ?? []}
                carregandoContas={contasEmpresa.isLoading}
                verificando={credito.verificando || !!processando}
                podeConfirmar={!valorBloqueado && !(contaObrigatoria && !form.campos.contaEmpresa)}
                onConfirmar={confirmar}
                confirmarRef={confirmarRef}
                numeroChequeRef={cheque ? numeroRef : undefined}
                dono={terceiro ? { valor: conta.dono, onBuscar: () => setBuscaDono(true), onLimpar: () => conta.setDono(null) } : undefined}
                cheque={
                  cheque ? (
                    <ChequeForm
                      cheque={conta}
                      bancos={bancos.data ?? []}
                      carregandoBancos={bancos.isLoading}
                      confirmarRef={confirmarRef}
                      numeroRef={numeroRef}
                      onTrocarConta={() => void conta.carregar(codigoClienteContas || undefined, true)}
                    />
                  ) : undefined
                }
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertaRestricaoCredito
        alerta={credito.alerta}
        onCancelar={credito.fecharAlerta}
        onLiberar={() => {
          setMensagemSenha(credito.alerta?.mensagem ?? "");
          credito.pedirSenha();
        }}
      />
      <SenhaLiberacaoDialog
        open={credito.senhaAberta}
        onOpenChange={credito.setSenhaAberta}
        codigoOperacao={26}
        mensagem={mensagemSenha || "Liberação de crédito"}
        observacao="Liberação de Crédito"
        n_controlecaixa={props.nControleCaixa}
        n_codigocupom={props.nCodigoCupom}
        onLiberado={credito.aoLiberar}
      />
      <SelecionarContaBancariaDialog
        open={conta.escolhendo}
        onOpenChange={conta.setEscolhendo}
        contas={conta.contasParaEscolher}
        onSelecionar={conta.preencher}
        onNovaConta={conta.limpar}
        codigoCliente={codigoClienteContas}
        nomeCliente={terceiro ? conta.dono?.nome : cliente.nome}
      />
      <BuscaClienteDialog
        open={buscaDono}
        onOpenChange={setBuscaDono}
        onSelecionar={(c) => {
          setBuscaDono(false);
          conta.setDono({ codigo: c.codigo, nome: c.nome, documento: c.documento });
          // Forma 3: carrega as contas do dono escolhido.
          void conta.carregar(c.codigo);
        }}
      />
    </>
  );
}

function Stepper({ passo }: { passo: 1 | 2 | 3 }) {
  const nomes = ["Valor", "Entrada", "Parcelas"];
  return (
    <ol className="flex items-center justify-center gap-2" aria-label="Passos do parcelamento">
      {nomes.map((nome, i) => {
        const n = i + 1;
        const feito = passo > n;
        return (
          <li key={nome} className="flex items-center gap-2">
            <span
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-full border text-sm font-bold transition-colors",
                passo === n && "border-primary bg-primary text-primary-foreground",
                feito && "border-success bg-success text-success-foreground",
                !feito && passo !== n && "border-border bg-muted text-muted-foreground",
              )}
              aria-current={passo === n ? "step" : undefined}
            >
              {feito ? <Check className="h-4 w-4" /> : n}
            </span>
            <span className="hidden text-xs text-muted-foreground sm:inline">{nome}</span>
            {n < 3 && <span className={cn("h-0.5 w-10 rounded-full", feito ? "bg-success" : "bg-border")} />}
          </li>
        );
      })}
    </ol>
  );
}
