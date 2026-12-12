import type { ImpressaoCupomRequisicao, ImpressaoCupomResposta } from "@easypdv/shared";
import type { Impressora } from "../domain/impressora";
import { montarCupomComanda } from "../domain/cupom-comanda";

const centavos = (reais: number) => Math.round(reais * 100);

function dataHoraLocal(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(d);
}

/** Impressão não fiscal da comanda (rota declarada no legado e nunca chamada — rotas.md §1.3). */
export class ImpressaoService {
  constructor(
    private readonly impressora: Impressora,
    private readonly agora: () => Date = () => new Date(),
  ) {}

  async imprimirCupom(req: ImpressaoCupomRequisicao, terminalCode: number): Promise<ImpressaoCupomResposta> {
    const linhas = montarCupomComanda({
      comanda: req.comanda,
      produtos: req.produtos.map((p) => ({
        descricao: p.descricao,
        quantidade: p.quantidade,
        valorUnitarioCentavos: centavos(p.valorUnitario),
        valorTotalCentavos: centavos(p.valorTotal),
      })),
      totalCentavos: centavos(req.total),
      emitidoEm: dataHoraLocal(this.agora()),
    });
    await this.impressora.imprimir({ titulo: `comanda ${req.comanda}`, linhas, terminalCode });
    return { success: true };
  }
}
