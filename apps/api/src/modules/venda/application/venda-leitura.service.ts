import { Injectable } from "@nestjs/common";
import type { Sql } from "../../../db/db.service";
import { paraCentavos } from "../domain/dinheiro";
import { VendaRepository } from "../infrastructure/venda.repository";

/** Venda pronta para documento fiscal. Valores em CENTAVOS. */
export interface VendaParaFiscal {
  saleId: number;
  cashSessionId: number;
  saleNumber: number;
  status: string;
  terminalCode: number;
  storeId: number;
  operatorId: number;
  /**
   * `null` para o consumidor final. `code` é o id interno de `pdv.customers` (o código do legado é
   * texto, "1-0001", e vai em `codeText`) — ver docs/api-modulos-2.md.
   */
  customer: { code: number | null; name: string | null; document: string | null; codeText?: string } | null;
  items: Array<{
    itemNumber: number;
    productCode: string;
    description: string;
    ncm: string | null;
    cfop: string | null;
    unit: string;
    quantity: number;
    unitPriceCentavos: number;
    totalCentavos: number;
    discountCentavos: number;
    /** Rateio do acréscimo geral (vOutro na NFC-e). Campo adicional, opcional para quem consome. */
    surchargeCentavos?: number;
  }>;
  payments: Array<{ methodCode: number; description: string; tPag: string; amountCentavos: number }>;
  totals: { grossCentavos: number; discountCentavos: number; surchargeCentavos: number; freightCentavos: number; netCentavos: number; paidCentavos: number; changeCentavos: number };
}

// CONTRATO combinado em docs/api-convencoes.md (dono API-2, usado pelo API-3 na NFC-e).
@Injectable()
export class VendaLeituraService {
  constructor(private readonly repo: VendaRepository = new VendaRepository()) {}

  /** Venda pela chave natural, com itens não estornados e lançamentos. `null` se não existir. */
  async obterParaFiscal(tx: Sql, cashSessionId: number, saleNumber: number): Promise<VendaParaFiscal | null> {
    const venda = await this.repo.vendaPorNumero(tx, cashSessionId, saleNumber);
    if (!venda) return null;
    const [itens, pagamentos, fiscais] = await Promise.all([
      this.repo.itens(tx, venda.id),
      this.repo.pagamentosParaFiscal(tx, venda.id),
      this.repo.dadosFiscais(tx, venda.id),
    ]);
    const ativos = itens.filter((i) => !i.is_voided);
    const desconto = ativos.reduce((s, i) => s + paraCentavos(i.discount_amount), 0);
    const acrescimo = ativos.reduce((s, i) => s + paraCentavos(i.surcharge_amount), 0);
    return {
      saleId: venda.id,
      cashSessionId: venda.cash_session_id,
      saleNumber: venda.number,
      status: venda.status,
      terminalCode: venda.terminal_code,
      storeId: venda.store_id,
      operatorId: venda.operator_id,
      customer:
        !fiscais || fiscais.is_final_consumer
          ? null
          : { code: fiscais.customer_id, codeText: fiscais.customer_code, name: fiscais.customer_name, document: fiscais.customer_tax_id },
      items: ativos.map((i) => ({
        itemNumber: i.line_number,
        productCode: i.product_code,
        description: i.description,
        ncm: i.ncm,
        cfop: i.cfop,
        unit: i.unit_symbol,
        quantity: i.quantity,
        unitPriceCentavos: paraCentavos(i.unit_price_gross),
        totalCentavos: paraCentavos(i.total_gross),
        discountCentavos: paraCentavos(i.discount_amount),
        surchargeCentavos: paraCentavos(i.surcharge_amount),
      })),
      payments: pagamentos.map((p) => ({
        methodCode: p.method_code,
        description: p.method_name,
        tPag: p.tpag,
        amountCentavos: paraCentavos(p.amount),
      })),
      totals: {
        grossCentavos: paraCentavos(venda.gross_total),
        discountCentavos: desconto,
        surchargeCentavos: acrescimo,
        freightCentavos: paraCentavos(venda.freight_total),
        netCentavos: paraCentavos(venda.net_total),
        paidCentavos: paraCentavos(venda.paid_total),
        changeCentavos: paraCentavos(venda.change_total),
      },
    };
  }
}
