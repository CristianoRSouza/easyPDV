import type { AdquirenteCartao, OperadoraCartao } from "@easypdv/shared";
import { paraReais, trocoNaoPermitido } from "@/modules/pagamentos/lib/centavos";
import type { CartaoPOSConfirmacao } from "../components/CartaoPOSDialog";
import { codigoDcpDaOpcao, ehParcelado, rotuloDaOpcao, type OpcaoPagamentoPOS } from "./opcoes";

export type PassoPOS = 1 | 2 | 3 | 4 | 5 | 6;

export const PASSOS_POS: { passo: PassoPOS; rotulo: string }[] = [
  { passo: 1, rotulo: "Valor" },
  { passo: 2, rotulo: "Adquirente" },
  { passo: 3, rotulo: "Bandeira" },
  { passo: 4, rotulo: "Opção" },
  { passo: 5, rotulo: "Parcelas" },
  { passo: 6, rotulo: "Autorização" },
];

export interface EstadoPOS {
  valorCentavos: number;
  restanteCentavos: number;
  permitirTroco?: string;
  adquirente: AdquirenteCartao | null;
  bandeira: OperadoraCartao | null;
  opcao: OpcaoPagamentoPOS;
  /** 0 = parcelado ainda sem escolha. */
  parcelas: number;
  cvDocNsu: string;
  autorizacao: string;
}

/** Mensagem de erro do passo (null = pode avançar). Mesmas regras do legado. */
export function validarPasso(passo: PassoPOS, e: EstadoPOS): string | null {
  switch (passo) {
    case 1:
      if (e.valorCentavos <= 0) return "Informe um valor válido";
      if (trocoNaoPermitido(e.valorCentavos, e.restanteCentavos, e.permitirTroco))
        return "Esta forma de pagamento não permite troco. O valor deve ser igual ao valor restante.";
      return null;
    case 2:
      return e.adquirente ? null : "Selecione um adquirente";
    case 3:
      return e.bandeira ? null : "Selecione uma bandeira";
    case 4:
      return null;
    case 5:
      return ehParcelado(e.opcao) && e.parcelas <= 0 ? "Selecione o número de parcelas" : null;
    case 6:
      return e.autorizacao.trim() ? null : "Informe o código de autorização";
  }
}

/** À vista pula o passo 5 (parcelas), nos dois sentidos. */
export function proximoPasso(passo: PassoPOS, opcao: OpcaoPagamentoPOS): PassoPOS {
  if (passo === 4) return ehParcelado(opcao) ? 5 : 6;
  return Math.min(6, passo + 1) as PassoPOS;
}

export function passoAnterior(passo: PassoPOS, opcao: OpcaoPagamentoPOS): PassoPOS {
  if (passo === 6 && !ehParcelado(opcao)) return 4;
  return Math.max(1, passo - 1) as PassoPOS;
}

/** Primeiro passo com erro (validação final antes de confirmar), ou null. */
export function primeiroErro(e: EstadoPOS): { passo: PassoPOS; mensagem: string } | null {
  for (const p of [1, 2, 3, 4, 5, 6] as PassoPOS[]) {
    const m = validarPasso(p, e);
    if (m) return { passo: p, mensagem: m };
  }
  return null;
}

/**
 * Monta o que o Checkout grava no `/venda/formapagto/add`.
 *
 * Correção do legado (decisoes.md item 6): o legado montava adquirente, bandeira, opção e CV/DOC
 * no payload, mas o `delphiApi` descartava esses campos; aqui vão no bloco `tef` (campos V2).
 */
export function montarConfirmacao(e: EstadoPOS): CartaoPOSConfirmacao {
  if (!e.adquirente || !e.bandeira) throw new Error("Adquirente e bandeira são obrigatórios");
  const parcelas = ehParcelado(e.opcao) ? Math.max(1, e.parcelas) : 1;
  const cvDoc = e.cvDocNsu.trim();
  const codigoOp = parseInt(e.bandeira.n_codigoopcartao, 10);
  return {
    valor: paraReais(e.valorCentavos),
    parcelas,
    descricao: `${rotuloDaOpcao(e.opcao)} - ${e.bandeira.str_descricao}`,
    tef: {
      FoiInformado: true,
      TefPos: "1",
      Autorizacao: e.autorizacao.trim(),
      NSU: cvDoc,
      IDAdquirente: e.adquirente.str_id,
      CodigoDCP: codigoDcpDaOpcao(e.opcao),
      CodigoOpCartao: Number.isFinite(codigoOp) ? codigoOp : 0,
      Adquirente: e.adquirente.str_adquirente,
      Bandeira: e.bandeira.str_descricao,
      CvDocNsu: cvDoc,
      OpcaoPagamento: e.opcao,
    },
  };
}
