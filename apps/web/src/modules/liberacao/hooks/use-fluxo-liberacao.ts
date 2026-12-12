"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DadosPedidoSenha } from "@easypdv/shared";
import { ApiError } from "@/shared/http/api-error";
import { useSessao } from "@/modules/sessao/hooks/use-sessao";
import { pedirSenha, validarSenha, verificarUltimoAcesso } from "../api/liberacao-api";
import { exigeDupla, idLiberacaoNumero } from "../lib/liberacao";

export interface ParametrosLiberacao {
  open: boolean;
  codigoOperacao: number;
  mensagem: string;
  observacao?: string;
  n_controlecaixa?: number;
  n_codigocupom?: number;
  onLiberado: (r: { idLiberacao: number | null; codigoOperadorLiberou: number }) => void;
  onOpenChange: (open: boolean) => void;
}

/** "ultimoacesso" = revalidar o próprio operador; "operacao" = liberador da operação. */
export type Fase = "carregando" | "ultimoacesso" | "operacao" | "erro";

export interface PrimeiraEtapa {
  codigo: number;
  nome: string;
  idLiberacao: number | null;
}

const msgDe = (r: unknown, padrao: string) => {
  const o = (r ?? {}) as { msgerro?: string; data?: { mensagem?: string } };
  return o.data?.mensagem || o.msgerro || padrao;
};

/**
 * Máquina do diálogo: `/operador/ultimoacesso` → (senha do operador) → `/operador/pedirsenha`
 * → (senha do liberador, 1 ou 2 etapas) → `onLiberado`. O legado deixava esse encadeamento
 * no `ParcelamentoDialog`; aqui ele mora no próprio diálogo, para qualquer operação.
 */
export function useFluxoLiberacao(p: ParametrosLiberacao) {
  const { data: sessao, isLoading: carregandoSessao } = useSessao();
  const [fase, setFase] = useState<Fase>("carregando");
  const [dados, setDados] = useState<DadosPedidoSenha | null>(null);
  const [erroFatal, setErroFatal] = useState("");
  const [erro, setErro] = useState("");
  const [etapa, setEtapa] = useState<1 | 2>(1);
  const [primeira, setPrimeira] = useState<PrimeiraEtapa | null>(null);
  const [validando, setValidando] = useState(false);
  // Cada abertura ganha um número; respostas de uma abertura anterior são descartadas.
  const execucao = useRef(0);
  const paramsRef = useRef(p);
  paramsRef.current = p;

  // Corrige o legado: o terminal vem da sessão (o `SenhaLiberacaoDialog` antigo mandava 7 fixo).
  const terminal = sessao?.codigoTerminal ?? null;

  const concluir = useCallback((idLiberacao: number | null, codigoOperadorLiberou: number) => {
    execucao.current++;
    paramsRef.current.onLiberado({ idLiberacao, codigoOperadorLiberou });
    paramsRef.current.onOpenChange(false);
  }, []);

  const falhar = (id: number, msg: string) => {
    if (id !== execucao.current) return;
    setErroFatal(msg);
    setFase("erro");
  };

  const pedirLiberador = useCallback(
    async (id: number) => {
      const { codigoOperacao, observacao, mensagem } = paramsRef.current;
      if (!sessao || terminal === null) return;
      const r = await pedirSenha({ codigo_operacao: codigoOperacao, observacao_senha: observacao || mensagem, codigo_terminal: terminal, leitor_biometrico_terminal: "N" });
      if (id !== execucao.current) return;
      if (!r?.success) return falhar(id, msgDe(r, "Não foi possível verificar a liberação."));
      if (!r.data.precisa_senha) return concluir(null, sessao.codigoOperador);
      setDados(r.data);
      setEtapa(1);
      setPrimeira(null);
      setErro("");
      setFase("operacao");
    },
    [sessao, terminal, concluir],
  );

  useEffect(() => {
    if (!p.open || carregandoSessao) return;
    const id = ++execucao.current;
    setFase("carregando");
    setDados(null);
    setErro("");
    setEtapa(1);
    setPrimeira(null);
    if (!sessao || terminal === null) {
      falhar(id, "Sessão sem terminal configurado. Entre novamente.");
      return;
    }
    void (async () => {
      try {
        const r = await verificarUltimoAcesso({ codigo_terminal: terminal, entrada_sistema: false });
        if (id !== execucao.current) return;
        if (!r?.success) return falhar(id, msgDe(r, "Não foi possível verificar o operador."));
        if (r.data.precisa_senha) {
          setDados(r.data);
          setFase("ultimoacesso");
          return;
        }
        await pedirLiberador(id);
      } catch (e) {
        falhar(id, e instanceof ApiError ? e.message : "Erro ao consultar a liberação.");
      }
    })();
    return () => {
      execucao.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reinicia só ao abrir
  }, [p.open, carregandoSessao]);

  const confirmar = useCallback(
    async (codigoTexto: string, senha: string): Promise<boolean> => {
      if (!dados || terminal === null || validando) return false;
      const codigo = Number(codigoTexto);
      const operador = dados.operadores.find((o) => o.n_codigooperador === codigo);
      if (!operador) {
        setErro("Operador não está na lista de liberadores desta operação.");
        return false;
      }
      if (etapa === 2 && primeira?.codigo === codigo) {
        setErro("Os operadores da 1ª e da 2ª etapa devem ser diferentes.");
        return false;
      }
      const id = execucao.current;
      const naOperacao = fase === "operacao";
      setValidando(true);
      setErro("");
      try {
        const { codigoOperacao, n_controlecaixa, n_codigocupom } = paramsRef.current;
        const r = await validarSenha({
          codigo_terminal: terminal,
          codigo_operador_digitado: codigo,
          senha_digitada: senha,
          codigo_nivel_acesso: dados.codigo_nivel_acesso,
          ok_leitor_biometrico: false,
          etapa,
          ...(naOperacao
            ? { codigo_operacao: codigoOperacao, n_controlecaixa, n_codigocupom, ...(etapa === 2 && primeira?.idLiberacao ? { id_liberacao: primeira.idLiberacao } : {}) }
            : {}),
        });
        if (id !== execucao.current) return false;
        if (!r?.success || !r.data.autorizado) {
          setErro(msgDe(r, "Senha ou permissão inválida."));
          return false;
        }
        if (!naOperacao) {
          setFase("carregando");
          await pedirLiberador(id);
          return true;
        }
        const idLib = idLiberacaoNumero(r.data.id_liberacao);
        if (etapa === 1 && exigeDupla(dados.ativaduplliberacao, operador)) {
          setPrimeira({ codigo, nome: operador.str_nome, idLiberacao: idLib });
          setEtapa(2);
          return true;
        }
        // Na dupla liberação vale como liberador quem validou a 1ª etapa.
        concluir(idLib ?? primeira?.idLiberacao ?? null, primeira?.codigo ?? codigo);
        return true;
      } catch (e) {
        const msg = e instanceof ApiError ? e.message : "Erro ao validar a senha. Tente novamente.";
        if (id === execucao.current) {
          if (naOperacao) setErro(msg);
          else falhar(id, msg);
        }
        return false;
      } finally {
        setValidando(false);
      }
    },
    [dados, terminal, validando, etapa, primeira, fase, pedirLiberador, concluir],
  );

  return { fase, dados, erroFatal, erro, setErro, etapa, primeira, validando, confirmar };
}
