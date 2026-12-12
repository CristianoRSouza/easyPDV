import { Injectable } from "@nestjs/common";
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import type { Sql } from "../../../db/db.service";
import { calcularPagamentos, calcularVenda, type SituacaoDosPagamentos } from "../domain/calculo-venda";
import { paraCentavos, paraReais } from "../domain/dinheiro";
import type { VendaRepository, VendaRow } from "../infrastructure/venda.repository";

/**
 * Recalcula e grava os totais da venda (itens, rateio do ajuste, frete, pagamentos e troco) na
 * transação da operação que mudou algo. Usado pela venda, pelos pagamentos e pelo TEF.
 * Os totais em `pdv.sales` são cache coerente; a fonte de verdade são itens e lançamentos.
 */
@Injectable()
export class TotaisVendaService {
  constructor(private readonly repo: VendaRepository) {}

  async recalcular(tx: Sql, saleId: number): Promise<VendaRow> {
    const venda = await this.repo.vendaPorId(tx, saleId);
    if (!venda) throw new ErroDoPdv("Venda não encontrada.", 404);
    const itens = await this.repo.itens(tx, saleId);

    const calc = calcularVenda(
      itens.map((i) => ({
        quantidade: i.quantity,
        precoUnitarioCentavos: paraCentavos(i.unit_price_gross),
        custoUnitarioCentavos: paraCentavos(i.unit_cost),
        estornado: i.is_voided,
        servico: i.is_service,
      })),
      {
        tipo: venda.adjustment_type,
        percentualComSinal: venda.adjustment_percent,
        valorComSinalCentavos: paraCentavos(venda.adjustment_amount),
      },
      paraCentavos(venda.freight_total),
    );

    for (const [k, item] of itens.entries()) {
      const c = calc.itens[k];
      await this.repo.gravarValoresDoItem(tx, item.id, {
        totalGross: paraReais(c.totalBrutoCentavos),
        discount: paraReais(c.descontoCentavos),
        surcharge: paraReais(c.acrescimoCentavos),
        totalNet: paraReais(c.totalLiquidoCentavos),
        unitNet: paraReais(c.precoLiquidoCentavos),
      });
    }

    const situacao = await this.recalcularTroco(tx, saleId, calc.totalLiquidoCentavos);

    await this.repo.gravarTotais(tx, saleId, {
      adjustmentAmount: venda.adjustment_type === "percent" ? paraReais(calc.ajusteCentavos) : null,
      productPercent: calc.produtos.percentualComSinal,
      productAmount: paraReais(calc.produtos.valorComSinalCentavos),
      servicePercent: calc.servicos.percentualComSinal,
      serviceAmount: paraReais(calc.servicos.valorComSinalCentavos),
      gross: paraReais(calc.totalBrutoCentavos),
      net: paraReais(calc.totalLiquidoCentavos),
      cost: paraReais(calc.totalCustoCentavos),
      otherReceipts: paraReais(calc.freteCentavos),
      paid: paraReais(situacao.totalPagoCentavos),
      change: paraReais(situacao.trocoCentavos),
      itemsCount: calc.qtdItens,
      goodsQuantity: calc.qtdMercadorias,
    });
    return (await this.repo.vendaPorId(tx, saleId))!;
  }

  /** Redistribui o troco dos lançamentos para o total informado e grava o de cada um. */
  private async recalcularTroco(tx: Sql, saleId: number, totalLiquidoCentavos: number): Promise<SituacaoDosPagamentos> {
    const pagamentos = await this.repo.pagamentosParaTroco(tx, saleId);
    const situacao = calcularPagamentos(
      totalLiquidoCentavos,
      pagamentos.map((p) => ({ valorCentavos: paraCentavos(p.amount), permiteTroco: p.allows_change })),
    );
    if (situacao.trocoInvalido.length > 0) {
      throw new ErroDoPdv(
        "A alteração deixaria um pagamento em dinheiro inteiro como troco. Exclua esse pagamento antes de continuar.",
        409,
      );
    }
    for (const [k, p] of pagamentos.entries()) {
      await this.repo.gravarTroco(tx, p.id, paraReais(situacao.trocos[k]));
    }
    return situacao;
  }
}
