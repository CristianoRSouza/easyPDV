import { Injectable, Logger } from "@nestjs/common";
import type {
  CaixaAberturaDadosResposta,
  CaixaAbrirRequisicao,
  CaixaAbrirResposta,
  CaixaStatusResposta,
} from "@easypdv/shared";
import { codigoDoTerminal } from "../../../common/auth/terminal";
import type { SessaoDoOperador } from "../../../common/auth/token.service";
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import type { DbService } from "../../../db/db.service";
import type { OperadorRepositorio } from "../../auth/infrastructure/operador.repositorio";
import { erroNaFamilia } from "../../catalogo/http/familia";
import type { TerminalRepositorio } from "../../loja/infrastructure/terminal.repositorio";
import { MSG_CAIXA, situacaoDoCaixa } from "../domain/caixa";
import type { CaixaRepositorio } from "../infrastructure/caixa.repositorio";

@Injectable()
export class CaixaService {
  private readonly log = new Logger("Caixa");

  constructor(
    private readonly db: DbService,
    private readonly caixas: CaixaRepositorio,
    private readonly terminais: TerminalRepositorio,
    private readonly operadores: OperadorRepositorio,
  ) {}

  private async terminalDaSessao(sessao: SessaoDoOperador, comAberto: boolean) {
    const codigo = codigoDoTerminal(sessao);
    const terminal = await this.terminais.porCodigo(codigo);
    if (!terminal) {
      const msg = MSG_CAIXA.terminalNaoEncontrado(codigo);
      throw new ErroDoPdv(msg, 404, comAberto ? { success: false, erro: msg, aberto: false } : { success: false, erro: msg });
    }
    return terminal;
  }

  /** GET /caixa/status — aberto só se a sessão `open` do terminal é de HOJE. */
  async status(sessao: SessaoDoOperador): Promise<CaixaStatusResposta> {
    const terminal = await this.terminalDaSessao(sessao, true);
    const aberta = await this.caixas.sessaoAberta(terminal.id);
    if (aberta && situacaoDoCaixa(aberta, aberta.hoje) === "aberto-hoje") {
      return { success: true, aberto: true, n_controlecaixa: aberta.id };
    }
    return { success: true, aberto: false };
  }

  /** GET /caixa/abertura — dados do diálogo de abertura. */
  async dadosAbertura(sessao: SessaoDoOperador): Promise<CaixaAberturaDadosResposta> {
    const terminal = await this.terminalDaSessao(sessao, false);
    const [agora, proximo, saldo] = await Promise.all([
      this.caixas.hoje(),
      this.caixas.proximoId(),
      this.caixas.saldoAnterior(terminal.id),
    ]);
    return {
      success: true,
      terminal: { codigo: terminal.code, nome: terminal.name },
      dataHoraServidor: agora?.data_hora ?? "",
      proximoControleCaixa: proximo,
      saldoAnterior: saldo,
    };
  }

  /**
   * POST /caixa/abertura. Trava o terminal (serializa aberturas concorrentes), encerra como
   * `expired` a sessão esquecida de dia anterior e recusa (409) se já houver caixa aberto hoje.
   */
  async abrir(sessao: SessaoDoOperador, req: CaixaAbrirRequisicao): Promise<CaixaAbrirResposta> {
    if (req.codigoOperador !== sessao.operatorId) throw erroNaFamilia("A", MSG_CAIXA.operadorDiferente, 403);
    const codigo = codigoDoTerminal(sessao);
    try {
      return await this.db.transaction(async (tx) => {
        const terminal = await this.terminais.porCodigo(codigo, tx, true);
        if (!terminal) throw erroNaFamilia("A", MSG_CAIXA.terminalNaoEncontrado(codigo), 404);
        if (!terminal.is_active) throw erroNaFamilia("A", MSG_CAIXA.terminalInativo(codigo), 403);
        const op = await this.operadores.porCodigo(sessao.operatorId, tx);
        if (!op || !op.is_active) throw erroNaFamilia("A", MSG_CAIXA.operadorInvalido, 403);

        const aberta = await this.caixas.sessaoAberta(terminal.id, tx, true);
        const situacao = situacaoDoCaixa(aberta, aberta?.hoje ?? "");
        if (situacao === "aberto-hoje") throw erroNaFamilia("A", MSG_CAIXA.jaAberto(terminal.name), 409);
        if (situacao === "esquecido") {
          await this.caixas.expirar(aberta!.id, tx);
          this.log.warn(`Caixa ${aberta!.id} do terminal ${terminal.code} (dia ${aberta!.business_date}) encerrado como expired.`);
        }

        const nova = await this.caixas.abrir(tx, { terminalId: terminal.id, operatorId: op.id, suprimentoReais: req.suprimentoInicial });
        await this.caixas.registrarSuprimentoInicial(tx, { cashSessionId: nova!.id, operatorId: op.id, valorReais: req.suprimentoInicial });
        return {
          success: true as const,
          caixa: {
            n_controlecaixa: nova!.id,
            terminal: { codigo: terminal.code, nome: terminal.name },
            dataAbertura: nova!.data,
            horaAbertura: nova!.hora,
          },
        };
      });
    } catch (e) {
      // Corrida que escapou da trava (não deveria): o índice único parcial barra a 2ª sessão.
      if ((e as { code?: string }).code === "23505") throw erroNaFamilia("A", MSG_CAIXA.jaAberto(String(codigo)), 409);
      throw e;
    }
  }
}
