import { Body, Controller, Get, HttpCode, Post, Query } from "@nestjs/common";
import {
  cidadeRequisicao,
  formasPagamentoPdvRequisicao,
  operadorasCartaoRequisicao,
  planosCartaoRequisicao,
  preferenciasFormaPagtoRequisicao,
  preferenciasRestaurarPadraoRequisicao,
  type AdquirentesCartaoResposta,
  type BancosResposta,
  type CbsUfResposta,
  type CidadeResposta,
  type ComandasPdvResposta,
  type ContasBancariasResposta,
  type FormasPagamentoPdvResposta,
  type MotoboyListaResposta,
  type NfceFormasPagamentoResposta,
  type OperadorasCartaoResposta,
  type PlanosCartaoResposta,
  type PreferenciasFormaPagtoResposta,
  type PreferenciasRestaurarPadraoResposta,
  type ProdutosPdvResposta,
} from "@easypdv/shared";
import { Sessao } from "../../../common/auth/sessao.decorator";
import type { SessaoDoOperador } from "../../../common/auth/token.service";
import { CatalogoService } from "../application/catalogo.service";
import { MSG_ERRO_INTERNO, naFamilia, validarNaFamilia } from "./familia";

/**
 * Catálogo e cadastros auxiliares. Cada rota mantém a família de envelope do legado:
 * D = array cru; C = `{success, statuscode, msgerro, data}`; B = `{success, statusCode, msgErro, data}`.
 */
@Controller()
export class CatalogoController {
  constructor(private readonly catalogo: CatalogoService) {}

  /** Erro: 500 `{ success:false, error }` (aqui é `error`, não `erro`). */
  @Get("produtos/pdv")
  produtos(): Promise<ProdutosPdvResposta> {
    return naFamilia({ corpo: { success: false, error: MSG_ERRO_INTERNO } }, () => this.catalogo.produtosPdv());
  }

  /** Erro: 500 com `[]`. */
  @Get("comandas/pdv")
  comandas(@Sessao() sessao: SessaoDoOperador): Promise<ComandasPdvResposta> {
    return naFamilia({ corpo: [] }, () => this.catalogo.comandasPdv(sessao));
  }

  @Post("formapagto/pdv")
  @HttpCode(200)
  formasPdv(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<FormasPagamentoPdvResposta> {
    return naFamilia("A", async () => {
      validarNaFamilia("A", formasPagamentoPdvRequisicao, corpo);
      return this.catalogo.formasPdv(sessao);
    });
  }

  @Post("preferencias/formapagto")
  @HttpCode(200)
  gravarPreferencia(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<PreferenciasFormaPagtoResposta> {
    return naFamilia("C", () => this.catalogo.gravarPreferencia(sessao, validarNaFamilia("C", preferenciasFormaPagtoRequisicao, corpo)));
  }

  @Post("preferencias/formapagto/restaurar-padrao")
  @HttpCode(200)
  restaurarPreferencias(@Sessao() sessao: SessaoDoOperador, @Body() corpo: unknown): Promise<PreferenciasRestaurarPadraoResposta> {
    return naFamilia("C", async () => {
      validarNaFamilia("C", preferenciasRestaurarPadraoRequisicao, corpo);
      return this.catalogo.restaurarPreferencias(sessao);
    });
  }

  @Get("nfce/formapagto")
  nfceFormas(): Promise<NfceFormasPagamentoResposta> {
    return naFamilia("C", () => this.catalogo.nfceFormas());
  }

  @Get("bancos")
  bancos(): Promise<BancosResposta> {
    return naFamilia("A", () => this.catalogo.bancos());
  }

  @Get("contas_bancarias")
  contasEmpresa(@Sessao() sessao: SessaoDoOperador): Promise<ContasBancariasResposta> {
    return naFamilia("B", () => this.catalogo.contasEmpresa(sessao));
  }

  @Get("adquirentecartao")
  adquirentes(): Promise<AdquirentesCartaoResposta> {
    return naFamilia("A", () => this.catalogo.adquirentes());
  }

  @Get("operadoracartao")
  bandeiras(@Query() query: unknown): Promise<OperadorasCartaoResposta> {
    return naFamilia("A", () => this.catalogo.bandeiras(validarNaFamilia("A", operadorasCartaoRequisicao, query).str_id));
  }

  @Get("planocartao")
  planos(@Query() query: unknown): Promise<PlanosCartaoResposta> {
    return naFamilia("A", async () => {
      const q = validarNaFamilia("A", planosCartaoRequisicao, query);
      return this.catalogo.planos(q.str_id, q.n_codigoopcartao);
    });
  }

  @Get("cbs/uf")
  ufs(): Promise<CbsUfResposta> {
    return naFamilia("C", () => this.catalogo.ufs());
  }

  @Get("cidade")
  cidades(@Query() query: unknown): Promise<CidadeResposta> {
    return naFamilia("C", () => this.catalogo.cidades(validarNaFamilia("C", cidadeRequisicao, query).uf));
  }

  @Get("motoboy/lista")
  motoboys(): Promise<MotoboyListaResposta> {
    return naFamilia("A", () => this.catalogo.motoboys());
  }
}
