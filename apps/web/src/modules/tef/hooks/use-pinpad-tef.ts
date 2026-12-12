"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/shared/http/api-error";
import { consultarStatus, desativarPinpad, inicializarPinpad, type ResultadoAgente } from "../api/agente-tef";
import { ativarPinpad } from "../api/tef-api";
import { useContextoTef } from "./use-contexto-tef";

export type EstadoPainelTEF = "aguardando" | "processando" | "sucesso" | "erro";

export interface PainelTEF {
  estado: EstadoPainelTEF;
  mensagem: string;
}

export type ConexaoPinpad = "desconectado" | "conectando" | "conectado" | "erro";

export interface ResultadoConexao {
  ok: boolean;
  mensagem: string;
}

interface OpcoesPinpad {
  /** Conecta sozinho quando fica `true` (diálogo aberto) e o contexto está pronto. */
  ativo: boolean;
  /** Título padrão do cabeçalho antes do backend responder. */
  tituloPadrao?: string;
  mensagemInicial?: string;
}

/**
 * Fluxo "ativar → status → init" compartilhado pelos 3 diálogos TEF (telas.md §3.5; o legado
 * copiava esta lógica em CartaoTEF:84-177, CancelarTEF:62-158 e TEFAdmin:105-337).
 *
 * 1. `POST /venda/tef/ativar-pinpad` → token do agente, `pinpad_body`, título;
 * 2. `GET /v2/status` → inicializado e com `terminalInfo`? pronto;
 * 3. senão `POST /v2/pinpad/init`.
 *
 * O token fica só em memória (estado React), nunca em storage nem em log. Também expõe o
 * painel de status (`TEFStatusPanel`), que cada diálogo usa para as próprias operações.
 */
export function usePinpadTEF({ ativo, tituloPadrao = "Solução TEF", mensagemInicial = "Aguardando conexão com o Pinpad..." }: OpcoesPinpad) {
  const contexto = useContextoTef();
  const [conexao, setConexao] = useState<ConexaoPinpad>("desconectado");
  const [token, setToken] = useState<string | null>(null);
  const [titulo, setTitulo] = useState(tituloPadrao);
  const [painel, setPainel] = useState<PainelTEF>({ estado: "aguardando", mensagem: mensagemInicial });
  // Cada conexão tem um número: resposta de uma conexão antiga (diálogo fechado/reaberto) é ignorada.
  const geracao = useRef(0);
  const jaConectouNestaAbertura = useRef(false);

  const atualizarPainel = useCallback((estado: EstadoPainelTEF, mensagem: string) => setPainel({ estado, mensagem }), []);

  const conectar = useCallback(
    async (forcarInit = false): Promise<ResultadoConexao> => {
      const minha = ++geracao.current;
      const vale = () => minha === geracao.current;
      const { codigoTerminal, codigoLoja } = contexto;
      if (!codigoTerminal || !codigoLoja) {
        const mensagem = "Erro: dados do terminal ou da loja não disponíveis.";
        setConexao("erro");
        atualizarPainel("erro", mensagem);
        return { ok: false, mensagem };
      }
      setConexao("conectando");
      atualizarPainel("processando", forcarInit ? "Carregando tabelas do TEF..." : "Obtendo configuração do TEF...");

      const falhou = (mensagem: string): ResultadoConexao => {
        if (vale()) {
          setConexao("erro");
          atualizarPainel("erro", mensagem);
        }
        return { ok: false, mensagem };
      };

      let credenciais;
      try {
        credenciais = await ativarPinpad({ codigo_terminal: codigoTerminal, CodigoLoja: codigoLoja });
      } catch (erro) {
        return falhou(erro instanceof ApiError && erro.status !== 0 ? erro.message : "Erro de comunicação com o servidor.");
      }
      if (!vale()) return { ok: false, mensagem: "Conexão substituída." };
      if (!credenciais.ok) return falhou(credenciais.mensagem);
      const { token: novoToken, titulo: novoTitulo, pinpadBody } = credenciais.dados;
      setToken(novoToken);
      setTitulo(novoTitulo);

      if (!forcarInit) {
        atualizarPainel("processando", "Verificando conexão do Pinpad...");
        const status = await consultarStatus(novoToken);
        if (!vale()) return { ok: false, mensagem: "Conexão substituída." };
        if (status.ok && status.dados.inicializado && status.dados.temTerminal) {
          const mensagem = `Pinpad ${status.dados.modelo} conectado`.replace(/\s+/g, " ").trim();
          setConexao("conectado");
          atualizarPainel("sucesso", mensagem);
          return { ok: true, mensagem };
        }
      }

      atualizarPainel("processando", forcarInit ? "Inicializando Pinpad..." : "Conectando ao Pinpad...");
      const init = await inicializarPinpad(novoToken, pinpadBody);
      if (!vale()) return { ok: false, mensagem: "Conexão substituída." };
      if (!init.ok) return falhou(init.mensagem);
      const modelo = init.dados.terminalInfo?.model ?? "";
      const loja = init.dados.merchantInfo?.fantasyName ?? "";
      const mensagem = forcarInit
        ? `Tabelas carregadas! Pinpad ${modelo} inicializado.`.replace(/\s+/g, " ")
        : `Pinpad ${modelo} conectado${loja ? ` - ${loja}` : ""}`.replace(/\s+/g, " ").trim();
      setConexao("conectado");
      atualizarPainel("sucesso", mensagem);
      return { ok: true, mensagem };
    },
    [contexto, atualizarPainel],
  );

  /** "Carga de tabelas": ativa e força o init, sem olhar o status. */
  const carregarTabelas = useCallback(() => conectar(true), [conectar]);

  const desativar = useCallback(async (): Promise<ResultadoAgente<null>> => {
    if (!token) return { ok: false, codigo: "ERRO_AGENTE", mensagem: "TEF não está conectado" };
    atualizarPainel("processando", "Desativando terminal TEF...");
    const r = await desativarPinpad(token);
    if (r.ok) {
      setConexao("desconectado");
      atualizarPainel("sucesso", "Terminal TEF desativado com sucesso!");
    } else {
      atualizarPainel("erro", r.mensagem);
    }
    return r;
  }, [token, atualizarPainel]);

  // Abre → conecta (uma vez por abertura, quando sessão/loja já carregaram). Fecha → descarta.
  useEffect(() => {
    if (!ativo) {
      geracao.current++;
      jaConectouNestaAbertura.current = false;
      return;
    }
    if (contexto.carregando || jaConectouNestaAbertura.current) return;
    jaConectouNestaAbertura.current = true;
    void conectar();
  }, [ativo, contexto.carregando, conectar]);

  useEffect(() => {
    if (ativo) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- limpa o token ao fechar o diálogo
    setToken(null);
    setConexao("desconectado");
    setTitulo(tituloPadrao);
    setPainel({ estado: "aguardando", mensagem: mensagemInicial });
  }, [ativo, tituloPadrao, mensagemInicial]);

  return {
    conexao,
    conectado: conexao === "conectado" && !!token,
    conectando: conexao === "conectando",
    token,
    titulo,
    painel,
    atualizarPainel,
    conectar,
    carregarTabelas,
    desativar,
    contexto,
  };
}

export type PinpadTEF = ReturnType<typeof usePinpadTEF>;
