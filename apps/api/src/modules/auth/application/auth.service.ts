import { Injectable } from "@nestjs/common";
import type { AuthLoginErro, AuthLoginRequisicao, AuthLoginResposta, AuthUsuarioResposta } from "@easypdv/shared";
import type { TokenService } from "../../../common/auth/token.service";
import { lerEnv } from "../../../config/env";
import { erroNaFamilia } from "../../catalogo/http/familia";
import type { TerminalRepositorio } from "../../loja/infrastructure/terminal.repositorio";
import { avaliarLogin, codigoDoOperador, MSG_AUTH } from "../domain/login";
import type { OperadorRepositorio } from "../infrastructure/operador.repositorio";

@Injectable()
export class AuthService {
  constructor(
    private readonly operadores: OperadorRepositorio,
    private readonly terminais: TerminalRepositorio,
    private readonly tokens: TokenService,
    private readonly terminalPadrao: number = lerEnv().DEFAULT_TERMINAL_ID,
  ) {}

  /** GET /auth/usuario/:codigo — etapa 1 do login (nome e foto). */
  async usuario(codigoTexto: string): Promise<AuthUsuarioResposta> {
    if (!codigoTexto.trim()) throw erroNaFamilia("A", MSG_AUTH.codigoNaoInformado, 400);
    const codigo = codigoDoOperador(codigoTexto);
    const op = codigo ? await this.operadores.porCodigo(codigo) : null;
    if (!op) throw erroNaFamilia("A", MSG_AUTH.naoEncontrado, 404);
    if (!op.is_active) throw erroNaFamilia("A", MSG_AUTH.inativo, 403);
    return { success: true, codigoOperador: op.code, nomeOperador: op.name, foto: await this.operadores.fotoBase64(op.code) };
  }

  /**
   * POST /auth/login. Senha errada devolve 200 `{success:false, erro}` (decisoes.md item 2):
   * no legado era 401, que derrubava a tela de login.
   */
  async login(req: AuthLoginRequisicao): Promise<AuthLoginResposta | AuthLoginErro> {
    const op = await this.operadores.porCodigo(req.codigoOperador);
    const senhaOk = op?.is_active ? await this.operadores.senhaConfere(op.code, req.senha) : false;
    const r = avaliarLogin(op, senhaOk);
    if (r.tipo === "nao-encontrado") throw erroNaFamilia("A", MSG_AUTH.naoEncontrado, 404);
    if (r.tipo === "inativo") throw erroNaFamilia("A", MSG_AUTH.inativo, 403);
    if (r.tipo === "senha-invalida") return { success: false, erro: MSG_AUTH.senhaInvalida };

    const codigoTerminal = req.codigo_terminal ?? this.terminalPadrao;
    const terminal = await this.terminais.porCodigo(codigoTerminal);
    if (!terminal) throw erroNaFamilia("A", MSG_AUTH.terminalNaoEncontrado(codigoTerminal), 404);
    if (!terminal.is_active) throw erroNaFamilia("A", MSG_AUTH.terminalInativo(codigoTerminal), 403);

    await this.operadores.registrarAcesso(op!.code);
    // Claims com CÓDIGOS (não ids internos): sub = operador, tm = terminal, st = loja.
    const token = await this.tokens.emitir({
      operatorId: op!.code,
      operatorName: op!.name,
      terminalId: terminal.code,
      storeId: terminal.store_code,
    });
    return { success: true, token, codigoOperador: op!.code, nomeOperador: op!.name };
  }
}
