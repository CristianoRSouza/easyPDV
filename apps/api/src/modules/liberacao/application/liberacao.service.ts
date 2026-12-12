import { Injectable } from "@nestjs/common";
import type {
  DadosPedidoSenha,
  OperadorPedirSenhaRequisicao,
  OperadorPedirSenhaResposta,
  OperadorUltimoAcessoRequisicao,
  OperadorUltimoAcessoResposta,
  OperadorValidarSenhaRequisicao,
  OperadorValidarSenhaResposta,
} from "@easypdv/shared";
import { codigoDoTerminal } from "../../../common/auth/terminal";
import { exigirLiberacao } from "../../../config/env";
import type { SessaoDoOperador } from "../../../common/auth/token.service";
import type { DbService, Sql } from "../../../db/db.service";
import { OperadorRepositorio, type OperadorRow } from "../../auth/infrastructure/operador.repositorio";
import { erroNaFamilia, simNao } from "../../catalogo/http/familia";
import { TerminalRepositorio } from "../../loja/infrastructure/terminal.repositorio";
import {
  avaliarAutorizador,
  exigeSegundaEtapa,
  MSG_LIB,
  OPERACAO_PADRAO_LEGADO,
  precisaRevalidarAcesso,
  recusaDaSegundaEtapa,
  recusaDoUso,
} from "../domain/liberacao";
import { LiberacaoRepositorio } from "../infrastructure/liberacao.repositorio";

type DadosValidacao = OperadorValidarSenhaResposta["data"];

function operadorLiberador(o: OperadorRow) {
  return {
    n_codigooperador: o.code,
    str_nome: o.name,
    str_codigocartao: o.badge_code ?? "",
    str_desativar_dupla_liberacao: simNao(o.skip_double_release),
  };
}

function envelope<T>(data: T) {
  return { success: true as const, statuscode: 200, msgerro: "", data };
}

/**
 * Liberação por senha (rotas `/operador/*`) e o contrato `registrarUso` usado pelas rotas
 * protegidas do API-2 (docs/api-convencoes.md "Contratos entre módulos").
 */
@Injectable()
export class LiberacaoService {
  constructor(
    private readonly db: DbService,
    private readonly liberacoes: LiberacaoRepositorio,
    private readonly operadores: OperadorRepositorio,
    private readonly terminais: TerminalRepositorio,
  ) {}

  /** Montagem à mão (testes de outros módulos): `LiberacaoService.criar(dbDeTeste())`. */
  static criar(db: DbService): LiberacaoService {
    return new LiberacaoService(db, new LiberacaoRepositorio(db), new OperadorRepositorio(db), new TerminalRepositorio(db));
  }

  /**
   * Consome uma liberação numa rota protegida, dentro da transação da rota.
   * - Com `idLiberacao`: confere existência, operação, terminal, venda, dupla liberação e reuso;
   *   marca como usada (com a etapa 1, se for etapa 2) e devolve quem liberou.
   * - Sem `idLiberacao`: comportamento do legado — o próprio operador da sessão é o liberador e
   *   nada é gravado (`authorizationId: null`).
   * `releasedByOperatorId` é o id INTERNO (`pdv.operators.id`), pronto para FK.
   * Recusa com `ErroDoPdv` cujo corpo traz as grafias das famílias B/C/C' (ver `corpoDeErro("multi")`).
   */
  async registrarUso(
    tx: Sql,
    p: {
      idLiberacao?: number | null;
      codigoOperacao: number;
      sessao: SessaoDoOperador;
      cashSessionId?: number | null;
      saleId?: number | null;
    },
  ): Promise<{ authorizationId: number | null; releasedByOperatorId: number }> {
    if (p.idLiberacao == null) {
      const op = await this.operadores.porCodigo(p.sessao.operatorId, tx);
      if (!op) throw erroNaFamilia("multi", MSG_LIB.operadorSessaoNaoEncontrado, 403);
      // Sem liberação: só passa se o próprio operador tem nível para a operação e ela não exige
      // dupla liberação. Senão 403 — é o sinal que o web usa para abrir o pedido de senha.
      // `EXIGIR_LIBERACAO=false` volta ao comportamento do legado (o operador libera a si mesmo),
      // usado na prova de paridade com o front antigo, que não conhece o pedido de senha.
      if (exigirLiberacao()) {
        const operacao = await this.liberacoes.operacao(p.codigoOperacao, tx);
        const exige = operacao?.requires_password && (operacao.double_release || op.access_level_rank < operacao.level_rank);
        if (exige) throw erroNaFamilia("multi", MSG_LIB.exigeLiberacao(operacao.name), 403);
      }
      return { authorizationId: null, releasedByOperatorId: op.id };
    }
    const id = p.idLiberacao;
    const lib = await this.liberacoes.porId(id, tx, true);
    const recusa = recusaDoUso(lib, id, {
      codigoOperacao: p.codigoOperacao,
      terminalCode: codigoDoTerminal(p.sessao),
      saleId: p.saleId,
    });
    if (recusa) throw erroNaFamilia("multi", recusa.msg, recusa.status);
    const ids = lib!.first_stage_authorization_id ? [lib!.id, lib!.first_stage_authorization_id] : [lib!.id];
    await this.liberacoes.marcarUsadas(tx, ids, { cashSessionId: p.cashSessionId, saleId: p.saleId });
    return { authorizationId: lib!.id, releasedByOperatorId: lib!.authorized_by_operator_id };
  }

  /** POST /operador/ultimoacesso — pede a senha do próprio operador se o último acesso expirou. */
  async ultimoAcesso(sessao: SessaoDoOperador, req: OperadorUltimoAcessoRequisicao, agora = new Date()): Promise<OperadorUltimoAcessoResposta> {
    const op = await this.operadores.porCodigo(sessao.operatorId);
    if (!op) throw erroNaFamilia("C", MSG_LIB.operadorSessaoNaoEncontrado, 404);
    let precisa = precisaRevalidarAcesso(op.last_access_at, agora);
    if (req.entrada_sistema) {
      await this.operadores.registrarAcesso(op.code);
      precisa = false;
    }
    const data: DadosPedidoSenha = {
      precisa_senha: precisa,
      tipo_senha: 1,
      mensagem: precisa ? MSG_LIB.ultimoAcessoExpirado : "",
      observacao_senha: MSG_LIB.observacaoUltimoAcesso,
      codigo_nivel_acesso: op.access_level_code,
      str_descr_nivel_acesso: op.access_level_description,
      ativaduplliberacao: "N",
      operadores: [operadorLiberador(op)],
    };
    return envelope(data);
  }

  /** POST /operador/pedirsenha — quem pode liberar a operação e se há dupla liberação. */
  async pedirSenha(_sessao: SessaoDoOperador, req: OperadorPedirSenhaRequisicao): Promise<OperadorPedirSenhaResposta> {
    const op = await this.liberacoes.operacao(req.codigo_operacao);
    if (!op) throw erroNaFamilia("C", MSG_LIB.operacaoNaoEncontrada(req.codigo_operacao), 404);
    const liberadores = op.requires_password ? await this.operadores.liberadores(op.level_rank) : [];
    if (op.requires_password && liberadores.length === 0) throw erroNaFamilia("C", MSG_LIB.semLiberadores, 409);
    const data: DadosPedidoSenha = {
      precisa_senha: op.requires_password,
      tipo_senha: 1,
      mensagem: op.requires_password ? MSG_LIB.exigeSenha(op.name, op.level_description) : MSG_LIB.semSenha,
      observacao_senha: req.observacao_senha || op.name,
      codigo_nivel_acesso: op.level_code,
      str_descr_nivel_acesso: op.level_description,
      ativaduplliberacao: simNao(op.double_release),
      operadores: liberadores.map(operadorLiberador),
    };
    return envelope(data);
  }

  /**
   * POST /operador/validarsenha. Senha/permissão recusada = 200 com `autorizado:false` (o front lê
   * `data.mensagem`). Autorizada = registro em `pdv.release_authorizations` e `data.id_liberacao`.
   * O terminal é SEMPRE o da sessão (o front legado manda 7 fixo, decisoes.md item 6).
   */
  async validarSenha(sessao: SessaoDoOperador, req: OperadorValidarSenhaRequisicao): Promise<OperadorValidarSenhaResposta> {
    const terminalCode = codigoDoTerminal(sessao);
    return this.db.transaction(async (tx) => {
      const terminal = await this.terminais.porCodigo(terminalCode, tx);
      if (!terminal) throw erroNaFamilia("C", MSG_LIB.terminalNaoEncontrado(terminalCode), 404);
      const solicitante = await this.operadores.porCodigo(sessao.operatorId, tx);
      if (!solicitante) throw erroNaFamilia("C", MSG_LIB.operadorSessaoNaoEncontrado, 403);

      const digitado = await this.operadores.porCodigo(req.codigo_operador_digitado, tx);
      const senhaOk = digitado?.is_active ? await this.operadores.senhaConfere(digitado.code, req.senha_digitada, tx) : false;
      const negar = (mensagem: string): OperadorValidarSenhaResposta => envelope<DadosValidacao>({ autorizado: false, mensagem });

      // Front legado sem `codigo_operacao` validando a si mesmo = confirmação do último acesso.
      if (req.codigo_operacao === undefined && digitado && digitado.code === solicitante.code) {
        const r = avaliarAutorizador(digitado, senhaOk, null);
        if (!r.autorizado) return negar(r.mensagem);
        await this.operadores.registrarAcesso(digitado.code, tx);
        return envelope<DadosValidacao>({
          autorizado: true,
          cod_operador_autorizador: digitado.code,
          nome_operador_autorizador: digitado.name,
          mensagem: MSG_LIB.acessoRevalidado,
        });
      }

      const codigoOperacao = req.codigo_operacao ?? OPERACAO_PADRAO_LEGADO;
      const op = await this.liberacoes.operacao(codigoOperacao, tx);
      if (!op) throw erroNaFamilia("C", MSG_LIB.operacaoNaoEncontrada(codigoOperacao), 404);
      const r = avaliarAutorizador(digitado, senhaOk, op.level_rank);
      if (!r.autorizado) return negar(r.mensagem);

      const venda = await this.liberacoes.vendaDoCupom(tx, req.n_controlecaixa, req.n_codigocupom);
      const base = {
        operacaoId: op.id,
        terminalId: terminal.id,
        cashSessionId: venda.cashSessionId,
        saleId: venda.saleId,
        solicitanteId: solicitante.id,
        autorizadorId: digitado!.id,
        observacao: op.name,
      };

      let id: number;
      let mensagem: string;
      if (req.etapa === 2) {
        const idEtapa1 = req.id_liberacao !== undefined ? Number(req.id_liberacao) : null;
        const etapa1 =
          idEtapa1 !== null && Number.isInteger(idEtapa1)
            ? await this.liberacoes.porId(idEtapa1, tx, true)
            : await this.liberacoes.ultimaEtapa1Pendente(tx, { terminalId: terminal.id, operacaoId: op.id, solicitanteId: solicitante.id });
        const recusa = recusaDaSegundaEtapa(etapa1, { codigoOperacao, terminalCode, autorizadorEtapa2Id: digitado!.id });
        if (recusa) return negar(recusa);
        id = await this.liberacoes.inserir(tx, {
          ...base,
          cashSessionId: base.cashSessionId,
          saleId: base.saleId ?? etapa1!.sale_id,
          etapa: 2,
          etapa1Id: etapa1!.id,
        });
        mensagem = MSG_LIB.autorizada(digitado!.name);
      } else {
        id = await this.liberacoes.inserir(tx, { ...base, etapa: 1, etapa1Id: null });
        mensagem = exigeSegundaEtapa(op.double_release, digitado!.skip_double_release) ? MSG_LIB.etapa1Ok : MSG_LIB.autorizada(digitado!.name);
      }
      return envelope<DadosValidacao>({
        autorizado: true,
        cod_operador_autorizador: digitado!.code,
        nome_operador_autorizador: digitado!.name,
        mensagem,
        id_liberacao: String(id),
      });
    });
  }
}
