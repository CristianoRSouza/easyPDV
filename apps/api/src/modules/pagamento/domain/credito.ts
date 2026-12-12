/**
 * Crédito do cliente para formas a prazo (`/venda/formapagto/credito/verificar` e o mesmo teste no
 * `/formapagto/add`). Valores em centavos.
 */
import { formatarReais } from "../../venda/domain/dinheiro";

export type SituacaoCredito = "released" | "negative" | "blocked" | "inactive";

export interface DadosDeCredito {
  formaExigeCliente: boolean; // forma a prazo (cheque, crediário, boleto, convênio)
  consumidorFinal: boolean;
  clienteAtivo: boolean;
  situacao: SituacaoCredito;
  limiteCentavos: number;
  emUsoCentavos: number; // parcelas em aberto do cliente
  valorCentavos: number; // valor a validar
  liberacaoInformada: boolean; // id_liberacao já obtido (decisoes.md item 8)
}

export interface ResultadoCredito {
  autorizado: boolean;
  precisa_confirmacao: boolean;
  /** 0 ok, 1 limite, 2 bloqueado, 3 negativado, 4 inativo, 5 cliente não identificado, 6 liberado por senha. */
  codigo_credito: number;
  mensagem: string;
  mensagens_detalhe: string[];
}

export const CODIGO_CREDITO = { OK: 0, LIMITE: 1, BLOQUEADO: 2, NEGATIVADO: 3, INATIVO: 4, SEM_CLIENTE: 5, LIBERADO: 6 } as const;

/**
 * Decisão (o front age assim: autorizado&&!precisa → segue; precisa → "Liberar mediante senha"
 * com a operação 26; senão → "Crédito não autorizado"):
 * - forma à vista → autorizado;
 * - consumidor final em forma a prazo ou cliente inativo → recusado sem liberação;
 * - liberação já informada → autorizado;
 * - bloqueado, negativado ou acima do limite → precisa de liberação.
 */
export function avaliarCredito(d: DadosDeCredito): ResultadoCredito {
  if (!d.formaExigeCliente) {
    return { autorizado: true, precisa_confirmacao: false, codigo_credito: CODIGO_CREDITO.OK, mensagem: "Crédito liberado.", mensagens_detalhe: [] };
  }
  if (d.consumidorFinal) {
    return {
      autorizado: false,
      precisa_confirmacao: false,
      codigo_credito: CODIGO_CREDITO.SEM_CLIENTE,
      mensagem: "Esta forma de pagamento exige um cliente identificado na venda.",
      mensagens_detalhe: ["Selecione o cliente (F9) antes de lançar o pagamento a prazo."],
    };
  }
  if (!d.clienteAtivo || d.situacao === "inactive") {
    return {
      autorizado: false,
      precisa_confirmacao: false,
      codigo_credito: CODIGO_CREDITO.INATIVO,
      mensagem: "Cliente inativo: crédito não autorizado.",
      mensagens_detalhe: ["Cliente inativo no cadastro."],
    };
  }
  if (d.liberacaoInformada) {
    return {
      autorizado: true,
      precisa_confirmacao: false,
      codigo_credito: CODIGO_CREDITO.LIBERADO,
      mensagem: "Crédito liberado mediante senha.",
      mensagens_detalhe: [],
    };
  }

  const detalhes: string[] = [];
  let codigo: number = CODIGO_CREDITO.OK;
  if (d.situacao === "blocked") {
    codigo = CODIGO_CREDITO.BLOQUEADO;
    detalhes.push("Crédito do cliente bloqueado.");
  }
  if (d.situacao === "negative") {
    codigo = codigo || CODIGO_CREDITO.NEGATIVADO;
    detalhes.push("Cliente negativado.");
  }
  const disponivel = d.limiteCentavos - d.emUsoCentavos;
  if (d.valorCentavos > disponivel) {
    codigo = codigo || CODIGO_CREDITO.LIMITE;
    detalhes.push(
      `Limite de crédito: ${formatarReais(d.limiteCentavos)}`,
      `Em aberto: ${formatarReais(d.emUsoCentavos)}`,
      `Disponível: ${formatarReais(Math.max(0, disponivel))}`,
      `Valor desta compra: ${formatarReais(d.valorCentavos)}`,
    );
  }
  if (codigo === CODIGO_CREDITO.OK) {
    return { autorizado: true, precisa_confirmacao: false, codigo_credito: codigo, mensagem: "Crédito liberado.", mensagens_detalhe: [] };
  }
  return {
    autorizado: false,
    precisa_confirmacao: true,
    codigo_credito: codigo,
    mensagem: `Restrição de crédito.\n${detalhes[0]}`,
    mensagens_detalhe: detalhes,
  };
}
