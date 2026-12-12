import { Injectable } from "@nestjs/common";
import type {
  AdquirentesCartaoResposta,
  BancosResposta,
  CbsUfResposta,
  CidadeResposta,
  ComandasPdvResposta,
  ContasBancariasResposta,
  FormasPagamentoPdvResposta,
  MotoboyListaResposta,
  NfceFormasPagamentoResposta,
  OperadorasCartaoResposta,
  PlanosCartaoResposta,
  PreferenciasFormaPagtoRequisicao,
  PreferenciasFormaPagtoResposta,
  PreferenciasRestaurarPadraoResposta,
  ProdutosPdvResposta,
} from "@easypdv/shared";
import { codigoDoTerminal } from "../../../common/auth/terminal";
import type { SessaoDoOperador } from "../../../common/auth/token.service";
import type { OperadorRepositorio } from "../../auth/infrastructure/operador.repositorio";
import type { TerminalRepositorio, TerminalRow } from "../../loja/infrastructure/terminal.repositorio";
import { decimalComoTexto, descricaoContaEmpresa, descricaoDcp, minutosDesde, normalizarCodigoForma } from "../domain/catalogo";
import type { CatalogoRepositorio } from "../infrastructure/catalogo.repositorio";
import { erroNaFamilia, simNao } from "../http/familia";

export const MSG_CATALOGO = {
  terminalNaoEncontrado: (codigo: number) => `Terminal não encontrado: ${codigo}`,
  formaNaoEncontrada: (codigo: number) => `Forma de pagamento não encontrada: ${codigo}`,
  preferenciaGravada: "Preferência gravada com sucesso.",
  preferenciasRestauradas: "Preferências restauradas para o padrão.",
} as const;

@Injectable()
export class CatalogoService {
  constructor(
    private readonly catalogo: CatalogoRepositorio,
    private readonly terminais: TerminalRepositorio,
    private readonly operadores: OperadorRepositorio,
  ) {}

  private async terminal(sessao: SessaoDoOperador, familia: "C" | "D-error"): Promise<TerminalRow> {
    const codigo = codigoDoTerminal(sessao);
    const t = await this.terminais.porCodigo(codigo);
    if (!t) throw erroNaFamilia(familia, MSG_CATALOGO.terminalNaoEncontrado(codigo), 404);
    return t;
  }

  /** Loja da requisição: a do terminal da sessão (cai na do token se o terminal sumiu). */
  private async codigoDaLoja(sessao: SessaoDoOperador): Promise<number> {
    const t = await this.terminais.porCodigo(codigoDoTerminal(sessao));
    return t?.store_code ?? sessao.storeId ?? 1;
  }

  /** Produtos de `public` (só leitura). `public` não guarda bytes da foto: `foto` vai "" e a URL em `fotoUrl`. */
  async produtosPdv(): Promise<ProdutosPdvResposta> {
    const linhas = await this.catalogo.produtosPdv();
    return linhas.map((p) => ({
      codigoProduto: p.code,
      codigoBarras: p.barcode ?? "",
      descricao: p.name,
      precoVenda: p.price,
      unidade: p.unit_symbol,
      foto: "",
      ...(p.image_url ? { fotoUrl: p.image_url } : {}),
    }));
  }

  /** Uma linha por comanda (no legado o GROUP BY por mesa/cliente duplicava). */
  async comandasPdv(sessao: SessaoDoOperador): Promise<ComandasPdvResposta> {
    const linhas = await this.catalogo.comandasAbertas(await this.codigoDaLoja(sessao));
    return linhas.map((c) => ({
      id: String(c.id),
      numeroComanda: c.number,
      numeroMesa: c.table_number ?? "",
      nomeCliente: c.customer_name ?? "",
      tempoAberto: minutosDesde(new Date(c.inicio), new Date(c.agora)),
      valorTotal: c.total,
    }));
  }

  /** O corpo do front é sempre `{0,0}`: terminal e operador vêm da sessão. -1/-2 saem como estão. */
  async formasPdv(sessao: SessaoDoOperador): Promise<FormasPagamentoPdvResposta> {
    const t = await this.terminais.porCodigo(codigoDoTerminal(sessao));
    const op = await this.operadores.porCodigo(sessao.operatorId);
    const linhas = await this.catalogo.formasPdv(t?.id ?? null, op?.id ?? null);
    return linhas.map((f) => ({
      codigoFormaPagto: f.code,
      descricao: f.name,
      permitir_troco: simNao(f.allows_change),
      ativa_cliente_venda: simNao(f.requires_customer),
      favorito: simNao(f.is_favorite),
      escondido: simNao(f.is_hidden),
      ordem: f.sort_order,
    }));
  }

  /** Grava a preferência no escopo do terminal da sessão (vale para todos os operadores dele). */
  async gravarPreferencia(sessao: SessaoDoOperador, req: PreferenciasFormaPagtoRequisicao): Promise<PreferenciasFormaPagtoResposta> {
    const t = await this.terminal(sessao, "C");
    const codigo = normalizarCodigoForma(req.codigoFormaPagto);
    const forma = await this.catalogo.formaPorCodigo(codigo);
    if (!forma || !forma.is_active) throw erroNaFamilia("C", MSG_CATALOGO.formaNaoEncontrada(req.codigoFormaPagto), 404);
    await this.catalogo.gravarPreferencia({
      terminalId: t.id,
      formaId: forma.id,
      favorito: req.favorito === "S",
      escondido: req.escondido === "S",
      ordem: req.ordem,
    });
    return { success: true, statuscode: 200, msgerro: MSG_CATALOGO.preferenciaGravada };
  }

  async restaurarPreferencias(sessao: SessaoDoOperador): Promise<PreferenciasRestaurarPadraoResposta> {
    const t = await this.terminal(sessao, "C");
    const op = await this.operadores.porCodigo(sessao.operatorId);
    await this.catalogo.apagarPreferencias(t.id, op?.id ?? null);
    return { success: true, statuscode: 200, msgerro: MSG_CATALOGO.preferenciasRestauradas };
  }

  async nfceFormas(): Promise<NfceFormasPagamentoResposta> {
    const linhas = await this.catalogo.nfceFormas();
    return {
      success: true,
      statuscode: 200,
      msgerro: "",
      data: linhas.map((f) => ({ str_codigo_formapgto: f.code, str_formapgto: f.name })),
    };
  }

  async bancos(): Promise<BancosResposta> {
    return (await this.catalogo.bancos()).map((b) => ({ str_codigobanco: b.code, str_nomebanco: b.name }));
  }

  async contasEmpresa(sessao: SessaoDoOperador): Promise<ContasBancariasResposta> {
    const contas = await this.catalogo.contasEmpresa(await this.codigoDaLoja(sessao));
    return {
      success: true,
      statusCode: 200,
      msgErro: "",
      data: {
        total: contas.length,
        contas_bancarias: contas.map((c) => ({ codigo_contabanco: c.code, descricao_completa: descricaoContaEmpresa(c) })),
      },
    };
  }

  async adquirentes(): Promise<AdquirentesCartaoResposta> {
    return (await this.catalogo.adquirentes()).map((a) => ({ str_id: a.code, str_adquirente: a.name, str_padrao: simNao(a.is_default) }));
  }

  async bandeiras(strId: string): Promise<OperadorasCartaoResposta> {
    return (await this.catalogo.bandeiras(strId)).map((b) => ({ n_codigoopcartao: String(b.code), str_descricao: b.name }));
  }

  /** Tudo string, como no legado. Bandeira não numérica = nenhum plano. */
  async planos(strId: string, codigoBandeira: string): Promise<PlanosCartaoResposta> {
    if (!/^\d{1,9}$/.test(codigoBandeira)) return [];
    const linhas = await this.catalogo.planos(strId, Number(codigoBandeira));
    return linhas.map((p) => ({
      n_codigodcp: String(p.dcp_type),
      str_descricaodcp: descricaoDcp(p.dcp_type),
      n_parcela: String(p.installments),
      n_tarifa: decimalComoTexto(p.fee_percent),
      n_tipo_calculo_d_pgto: String(p.settlement_calc_type),
      n_dias_pagto: String(p.settlement_days),
      n_codigocontabanco: p.account_code != null ? String(p.account_code) : "",
    }));
  }

  async ufs(): Promise<CbsUfResposta> {
    const linhas = await this.catalogo.ufs();
    return { success: true, statuscode: 200, msgerro: "", data: linhas.map((u) => ({ codigo: u.ibge_code, sigla: u.abbreviation, nome: u.name })) };
  }

  async cidades(uf: string): Promise<CidadeResposta> {
    const linhas = await this.catalogo.cidades(uf);
    return {
      success: true,
      statuscode: 200,
      msgerro: "",
      data: linhas.map((c) => ({
        str_codigocidade: String(c.ibge_code),
        str_estado: c.abbreviation,
        str_cidade: c.name,
        str_cep: c.zip_code ?? "",
      })),
    };
  }

  async motoboys(): Promise<MotoboyListaResposta> {
    const linhas = await this.catalogo.motoboys();
    return { success: true, motoboys: linhas.map((m) => ({ codigoFuncionario: m.code, nomeCompleto: m.name })) };
  }
}
