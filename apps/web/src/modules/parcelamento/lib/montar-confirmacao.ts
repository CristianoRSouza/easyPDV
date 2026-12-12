import { paraReais } from "@/modules/pagamentos/lib/centavos";
import { dataParaApi } from "@/modules/pagamentos/lib/datas";
import type { ParcelamentoConfirmacao } from "../components/ParcelamentoDialog";
import { camposChequeFaltando, statusContaDoModo, type DadosCheque, type ModoContaCheque } from "./cheque";
import { podeManterMesmoDia } from "./prazo-datas";

export interface EstadoParcelamento {
  valorCentavos: number;
  ativarEntrada: boolean;
  prazoEntrada: number;
  dataEntrada: string;
  qtdeParcelas: number;
  prazo: number;
  dataPrimeiroVencimento: string;
  /** `codigo_contabanco` da conta da empresa ("" = nenhuma). */
  contaEmpresa: string;
  manterMesmoDiaMes: boolean;
}

export interface EstadoCheque {
  dados: DadosCheque;
  modo: ModoContaCheque;
  /** `str_codigoconta` da conta selecionada ("" ao inserir). */
  strCodigoConta: string;
  /** Código do cliente dono (só forma 3). */
  codigoDono: string;
}

export const ehCheque = (codigoForma: number) => codigoForma === 2 || codigoForma === 3;

/** Primeira regra violada antes de verificar o crédito (mesma ordem do legado), ou null. */
export function validarParcelamento(p: {
  codigoForma: number;
  estado: EstadoParcelamento;
  cheque: EstadoCheque | null;
  restanteCentavos: number;
  permitirTroco: string | undefined;
}): { titulo: string; descricao: string } | null {
  const { codigoForma, estado, cheque } = p;
  if (estado.valorCentavos <= 0) return { titulo: "Valor inválido", descricao: "Por favor, informe um valor maior que zero." };
  if (codigoForma === 3 && !cheque?.codigoDono) {
    return { titulo: "Cliente dono do cheque não informado", descricao: "Para cheque de terceiro, é obrigatório informar o cliente dono do cheque." };
  }
  if (ehCheque(codigoForma)) {
    const faltando = camposChequeFaltando(cheque?.dados ?? { banco: "", comp: "", agencia: "", agenciaD: "", c1: "", conta: "", c2: "", numero: "", c3: "" });
    if (faltando.length) return { titulo: "Dados do cheque incompletos", descricao: `Preencha: ${faltando.join(", ")}.` };
  }
  if (codigoForma === 4 && !estado.contaEmpresa) return { titulo: "Conta bancária obrigatória", descricao: "Por favor, selecione uma conta bancária." };
  if (p.permitirTroco === "N" && estado.valorCentavos > p.restanteCentavos) {
    return { titulo: "Troco não permitido", descricao: "Esta forma de pagamento não permite troco." };
  }
  return null;
}

/** Monta o que o Checkout manda no `/venda/formapagto/add` (blocos parcelamento, banco e cheque). */
export function montarConfirmacao(p: {
  codigoForma: number;
  estado: EstadoParcelamento;
  cheque?: EstadoCheque | null;
  idLiberacao?: string;
}): ParcelamentoConfirmacao {
  const { estado, cheque } = p;
  const confirmacao: ParcelamentoConfirmacao = {
    valor: paraReais(estado.valorCentavos),
    parcelamento: {
      FoiInformado: true,
      AtivarEntrada: estado.ativarEntrada,
      PrazoDiasEntrada: estado.ativarEntrada ? estado.prazoEntrada : 0,
      DataEntradaISO: estado.ativarEntrada ? dataParaApi(estado.dataEntrada) : "",
      Parcelas: Math.max(1, estado.qtdeParcelas),
      PrazoDias: estado.prazo,
      DataVencimento: dataParaApi(estado.dataPrimeiroVencimento),
      // Correção do legado: o `|| true` do delphiApi mandava sempre true; aqui vai o escolhido
      // (e só pode ser true com prazo de 30 dias).
      ManterMesmoDiaMes: estado.manterMesmoDiaMes && podeManterMesmoDia(estado.prazo),
    },
  };
  const contaEmpresa = estado.contaEmpresa ? parseInt(estado.contaEmpresa, 10) || 0 : 0;
  if (ehCheque(p.codigoForma) && cheque) {
    const d = cheque.dados;
    confirmacao.banco = { CodContaBancaria: contaEmpresa, CodigoConta: cheque.strCodigoConta, CodigoBanco: d.banco, Agencia: d.agencia, Digito: d.agenciaD };
    confirmacao.cheque = {
      C1: d.c1,
      Conta: d.conta,
      C2: d.c2,
      Comp: d.comp,
      NumeroCheque: d.numero,
      C3: d.c3,
      StatusConta: statusContaDoModo(cheque.modo),
      ClienteDonoCH: p.codigoForma === 3 ? cheque.codigoDono : "",
    };
  } else if (contaEmpresa) {
    confirmacao.banco = { CodContaBancaria: contaEmpresa };
  }
  if (p.idLiberacao) confirmacao.idLiberacao = p.idLiberacao;
  return confirmacao;
}
