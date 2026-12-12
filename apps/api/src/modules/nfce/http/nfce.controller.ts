import { Body, Controller, HttpCode, Inject, Post } from "@nestjs/common";
import {
  nfceCancelarRequisicao,
  nfceCorrigirNcmRequisicao,
  nfceEmitirRequisicao,
  nfceImprimirRequisicao,
  nfceValidarNcmCadastroRequisicao,
  nfceValidarNcmRequisicao,
  nfceVerificarRequisicao,
  type NfceCancelarResposta,
  type NfceCorrigirNcmResposta,
  type NfceEmitirResposta,
  type NfceImprimirResposta,
  type NfceValidarNcmCadastroResposta,
  type NfceValidarNcmResposta,
  type NfceVerificarResposta,
} from "@easypdv/shared";
import { Sessao } from "../../../common/auth/sessao.decorator";
import type { SessaoDoOperador } from "../../../common/auth/token.service";
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import { validar } from "../../../common/http/validar";
import { NcmService } from "../application/ncm.service";
import { NfceService } from "../application/nfce.service";

type Corpo = Record<string, unknown>;

/**
 * Reembala o erro no envelope da rota (família B, com as variações que o front lê em cada uma).
 * Erro que não é de negócio segue para o filtro global (500).
 */
function erroNaRota(e: unknown, montar: (msg: string, status: number, original: Corpo) => Corpo): never {
  if (e instanceof ErroDoPdv) throw new ErroDoPdv(e.message, e.status, montar(e.message, e.status, e.corpo));
  throw e;
}

const familiaB = (msg: string, status: number): Corpo => ({ success: false, statusCode: status, msgErro: msg });
/** emitir e imprimir: o front lê `msgErro || erro`. */
const comErro = (msg: string, status: number): Corpo => ({ ...familiaB(msg, status), erro: msg });
/** cancelar: o front lê `msgErro || error` (`error`, não `erro`). */
const comError = (msg: string, status: number): Corpo => ({ ...familiaB(msg, status), error: msg });
/** validar-ncm-cadastro: o front lê `msg || msgErro`. */
const comMsg = (msg: string, status: number): Corpo => ({ ...familiaB(msg, status), status, msg });

/** Inteiro do corpo cru (para montar `data` mesmo quando a validação falha). */
function int(v: unknown): number {
  const n = Number(v);
  return Number.isInteger(n) ? n : 0;
}

@Controller("nfce")
export class NfceController {
  constructor(
    @Inject(NfceService) private readonly nfce: NfceService,
    @Inject(NcmService) private readonly ncm: NcmService,
  ) {}

  @Post("verificar")
  @HttpCode(200)
  async verificar(@Body() corpo: unknown): Promise<NfceVerificarResposta> {
    try {
      return await this.nfce.verificar(validar(nfceVerificarRequisicao, corpo));
    } catch (e) {
      erroNaRota(e, familiaB);
    }
  }

  /** O front lê `data.tem_pendencias` sem olhar `success`: `data` vem sempre, até no erro. */
  @Post("validar-ncm")
  @HttpCode(200)
  async validarNcm(@Body() corpo: unknown): Promise<NfceValidarNcmResposta> {
    try {
      return await this.ncm.validarVenda(validar(nfceValidarNcmRequisicao, corpo));
    } catch (e) {
      erroNaRota(e, (msg, status, original) => {
        const c = (corpo ?? {}) as Corpo;
        const data = original.data ?? {
          n_controlecaixa: int(c.n_controlecaixa),
          n_codigocupom: int(c.n_codigocupom),
          n_controleorcamento: int(c.n_controleorcamento),
          n_codigoorcamento: int(c.n_codigoorcamento),
          tem_pendencias: false,
          total_itens_pendentes: 0,
          itens: [],
        };
        return { ...familiaB(msg, status), data };
      });
    }
  }

  @Post("validar-ncm-cadastro")
  @HttpCode(200)
  async validarNcmCadastro(@Body() corpo: unknown): Promise<NfceValidarNcmCadastroResposta> {
    try {
      return await this.ncm.validarCadastro(validar(nfceValidarNcmCadastroRequisicao, corpo).ncm);
    } catch (e) {
      erroNaRota(e, comMsg);
    }
  }

  @Post("corrigir-ncm")
  @HttpCode(200)
  async corrigirNcm(@Body() corpo: unknown): Promise<NfceCorrigirNcmResposta> {
    try {
      return await this.ncm.corrigir(validar(nfceCorrigirNcmRequisicao, corpo));
    } catch (e) {
      erroNaRota(e, (msg, status, original) => ({ ...comErro(msg, status), ...(original.data ? { data: original.data } : {}) }));
    }
  }

  @Post("emitir")
  @HttpCode(200)
  async emitir(@Body() corpo: unknown, @Sessao() sessao: SessaoDoOperador): Promise<NfceEmitirResposta> {
    try {
      return await this.nfce.emitir(validar(nfceEmitirRequisicao, corpo), sessao);
    } catch (e) {
      erroNaRota(e, comErro);
    }
  }

  @Post("imprimir")
  @HttpCode(200)
  async imprimir(@Body() corpo: unknown): Promise<NfceImprimirResposta> {
    try {
      return await this.nfce.imprimir(validar(nfceImprimirRequisicao, corpo));
    } catch (e) {
      erroNaRota(e, comErro);
    }
  }

  @Post("cancelar")
  @HttpCode(200)
  async cancelar(@Body() corpo: unknown, @Sessao() sessao: SessaoDoOperador): Promise<NfceCancelarResposta> {
    try {
      return await this.nfce.cancelar(validar(nfceCancelarRequisicao, corpo), sessao);
    } catch (e) {
      erroNaRota(e, comError);
    }
  }
}
