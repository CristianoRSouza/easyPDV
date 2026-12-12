"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useVenda } from "@/modules/venda/hooks/venda-context";
import { autorizarPagamento, cancelarTransacao, confirmarTransacao, desfazerTransacao } from "../api/agente-tef";
import { finalizarTransacao } from "../api/tef-api";
import { montarAutorizacao, opcaoParcelada, tipoTransacaoFinalizar, type OpcaoPagamentoTEF } from "../lib/opcoes";
import {
  registrosPendentesDaVenda,
  removerRegistroPendente,
  salvarRegistroPendente,
  type RegistroTefPendente,
} from "../lib/registro-pendente";
import { comRetentativa } from "../lib/retentativa";
import { apagarCentavos, digitarCentavos, reaisParaCentavos } from "../lib/valor";
import { useRegistrarEventoTef } from "./use-eventos-tef";
import { usePinpadTEF } from "./use-pinpad-tef";
import { useTEFPendentes } from "./use-tef-pendentes";
import { useTravaOperacao } from "./use-trava-operacao";

/**
 * - `valor` / `opcao` / `parcelas`: passos do assistente (como o legado);
 * - `pendentes`: o agente tem transações não confirmadas — resolver antes de cobrar;
 * - `processando`: cobrando no pinpad;
 * - `registrando`: aprovado, gravando o pagamento no backend;
 * - `pendente-registro`: APROVADO NO CARTÃO e ainda não gravado — tentar de novo ou desfazer;
 * - `desfazendo`: estornando no agente;
 * - `concluido`: pagamento gravado.
 */
export type FaseCobranca =
  | "valor"
  | "opcao"
  | "parcelas"
  | "pendentes"
  | "processando"
  | "registrando"
  | "pendente-registro"
  | "desfazendo"
  | "concluido";

const FASES_LIVRES: ReadonlyArray<FaseCobranca> = ["valor", "opcao", "parcelas", "pendentes", "concluido"];

/** Tentativas de confirmação no agente logo após a aprovação. */
const TENTATIVAS_CONFIRMACAO = 2;

interface Opcoes {
  open: boolean;
  valorRestante: number;
  permitirTroco?: string;
  onPagamentoRegistrado: () => void;
  /** Fecha o diálogo (sem passar pelas travas). */
  fechar: () => void;
}

/**
 * Cobrança TEF (porta do `CartaoTEFDialog.tsx`), com as garantias de dinheiro de
 * decisoes.md item 7 (ver docs/web-tef.md):
 * 1. aprovado no agente → o NSU e o corpo do `finalizar-transacao` vão para o localStorage
 *    ANTES de qualquer outra chamada;
 * 2. confirma no agente (`/v2/charge/confirmation/{nsu}`), como o legado;
 * 3. grava no backend (`finalizar-transacao`, idempotente por NSU) com retentativas;
 * 4. se 2 ou 3 falharem, o diálogo NÃO fecha como sucesso: fica em `pendente-registro`, com
 *    "tentar de novo" ou "desfazer" (cancelamento/reversal no agente, registrado em `/tef/eventos`).
 * Uma operação de cada vez (trava síncrona): duplo clique ou Enter repetido não cobram 2×.
 */
export function useCobrancaTEF({ open, valorRestante, permitirTroco = "S", onPagamentoRegistrado, fechar }: Opcoes) {
  const pinpad = usePinpadTEF({ ativo: open, mensagemInicial: "Aguardando início da transação..." });
  const { vendaAberta } = useVenda();
  const registrarEvento = useRegistrarEventoTef();
  const { ocupado, executar } = useTravaOperacao();
  const { atualizarPainel } = pinpad;
  const pendentes = useTEFPendentes({ token: pinpad.token, origem: "CHECKOUT", atualizarPainel, venda: vendaAberta });

  const [fase, setFase] = useState<FaseCobranca>("valor");
  const [valorCentavos, setValorCentavos] = useState(0);
  const [primeiraDigitacao, setPrimeiraDigitacao] = useState(true);
  const [opcao, setOpcao] = useState<OpcaoPagamentoTEF | null>(null);
  const [parcelas, setParcelas] = useState("");
  const [transacionadoCentavos, setTransacionadoCentavos] = useState(0);
  const [registro, setRegistro] = useState<RegistroTefPendente | null>(null);
  const [erroRegistro, setErroRegistro] = useState<string | null>(null);
  const verificouPendentes = useRef(false);
  const valorRestanteRef = useRef(valorRestante);
  valorRestanteRef.current = valorRestante;
  const chaveVenda = vendaAberta ? `${vendaAberta.n_controlecaixa}:${vendaAberta.n_codigocupom}` : "";

  // Abre: reinicia o assistente. Se esta venda tem uma aprovação não registrada (diálogo
  // fechado no meio, página recarregada), ela volta primeiro — nada de cobrar de novo.
  useEffect(() => {
    if (!open) {
      verificouPendentes.current = false;
      return;
    }
    const pendente = vendaAberta ? registrosPendentesDaVenda(vendaAberta.n_controlecaixa, vendaAberta.n_codigocupom)[0] : undefined;
    /* eslint-disable react-hooks/set-state-in-effect -- reinício a cada abertura, como o legado */
    setValorCentavos(reaisParaCentavos(valorRestanteRef.current));
    setPrimeiraDigitacao(true);
    setOpcao(null);
    setParcelas("");
    setTransacionadoCentavos(pendente ? reaisParaCentavos(pendente.requisicao.valor) : 0);
    setRegistro(pendente ?? null);
    setErroRegistro(pendente ? "Há uma transação aprovada no cartão que ainda não foi registrada nesta venda." : null);
    setFase(pendente ? "pendente-registro" : "valor");
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, chaveVenda]);

  const verificarPendentes = useCallback(async () => {
    const lista = await pendentes.listar(true);
    if (lista && lista.length > 0) {
      setFase((f) => (FASES_LIVRES.includes(f) ? "pendentes" : f));
      toast.warning("Há transações TEF pendentes no pinpad. Resolva-as antes de uma nova cobrança.");
    }
  }, [pendentes]);

  // Pinpad conectado → consulta as pendências do agente antes da 1ª cobrança.
  useEffect(() => {
    if (!open || !pinpad.conectado || verificouPendentes.current) return;
    verificouPendentes.current = true;
    void verificarPendentes();
  }, [open, pinpad.conectado, verificarPendentes]);

  // Lista de pendentes zerada → libera a cobrança.
  useEffect(() => {
    if (fase === "pendentes" && pendentes.consultado && !pendentes.carregando && pendentes.pendentes.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- transição derivada da lista do agente
      setFase("valor");
    }
  }, [fase, pendentes.consultado, pendentes.carregando, pendentes.pendentes.length]);

  // ------------------------------------------------------------------ valores
  const valorReais = valorCentavos / 100;
  const trocoNaoPermitido = permitirTroco === "N" && valorCentavos > reaisParaCentavos(valorRestante);
  const pendenteCentavos = Math.max(0, valorCentavos - transacionadoCentavos);
  const trocoCentavos = Math.max(0, transacionadoCentavos - valorCentavos);
  const numeroParcelas = Number.parseInt(parcelas, 10) || 0;

  const digitar = useCallback(
    (tecla: string) => {
      if (fase !== "valor") return;
      setValorCentavos((v) => digitarCentavos(v, tecla, primeiraDigitacao));
      setPrimeiraDigitacao(false);
    },
    [fase, primeiraDigitacao],
  );
  const apagar = useCallback(() => {
    if (fase === "valor") setValorCentavos(apagarCentavos);
  }, [fase]);
  const limpar = useCallback(() => {
    if (fase !== "valor") return;
    setValorCentavos(0);
    setPrimeiraDigitacao(true);
  }, [fase]);

  const digitarParcela = useCallback((tecla: string) => setParcelas((p) => (p.length < 2 ? `${p}${tecla}`.replace(/^0+/, "") : p)), []);
  const apagarParcela = useCallback(() => setParcelas((p) => p.slice(0, -1)), []);
  const limparParcelas = useCallback(() => setParcelas(""), []);

  const confirmarValor = useCallback(() => {
    if (fase === "valor" && valorCentavos > 0 && !trocoNaoPermitido) setFase("opcao");
  }, [fase, valorCentavos, trocoNaoPermitido]);

  const voltar = useCallback(() => {
    if (fase === "opcao") setFase("valor");
    else if (fase === "parcelas") setFase("opcao");
  }, [fase]);

  // ------------------------------------------------------------------ registro no backend
  const concluir = useCallback(
    (reg: RegistroTefPendente) => {
      removerRegistroPendente(reg.nsu);
      setRegistro(null);
      setErroRegistro(null);
      setFase("concluido");
      const autorizacao = reg.requisicao.tef_cod_autorizacao ? ` Autorização: ${reg.requisicao.tef_cod_autorizacao}` : "";
      atualizarPainel("sucesso", `Aprovado e registrado!${autorizacao}`);
      toast.success("Pagamento TEF registrado!");
      onPagamentoRegistrado();
      fechar();
    },
    [atualizarPainel, onPagamentoRegistrado, fechar],
  );

  const ficarPendente = useCallback(
    (reg: RegistroTefPendente, motivo: string) => {
      setRegistro(reg);
      setErroRegistro(motivo);
      setFase("pendente-registro");
      atualizarPainel("erro", `Aprovado no cartão, pendente de registro: ${motivo}`);
      toast.error(`Pagamento aprovado no cartão, mas não registrado: ${motivo}`);
    },
    [atualizarPainel],
  );

  /** Confirma no agente (se ainda não) e grava no backend. Só grava o que está confirmado. */
  const confirmarERegistrar = useCallback(
    async (inicial: RegistroTefPendente, token: string | null) => {
      let reg = inicial;
      if (!reg.confirmadoNoAgente) {
        if (!token) return ficarPendente(reg, "Pinpad não conectado para confirmar a transação.");
        atualizarPainel("processando", "Confirmando transação...");
        let ultimaMensagem = "";
        for (let i = 0; i < TENTATIVAS_CONFIRMACAO && !reg.confirmadoNoAgente; i++) {
          const c = await confirmarTransacao(token, reg.nsu);
          if (c.ok) reg = { ...reg, confirmadoNoAgente: true };
          else ultimaMensagem = c.mensagem;
        }
        salvarRegistroPendente(reg);
        setRegistro(reg);
        if (!reg.confirmadoNoAgente) return ficarPendente(reg, `Não foi possível confirmar no pinpad (${ultimaMensagem}).`);
      }
      setFase("registrando");
      atualizarPainel("processando", "Registrando transação...");
      const r = await comRetentativa(() => finalizarTransacao(reg.requisicao));
      if (r.ok) return concluir(reg);
      return ficarPendente(reg, r.mensagem);
    },
    [atualizarPainel, concluir, ficarPendente],
  );

  // ------------------------------------------------------------------ cobrança
  const cobrar = useCallback(
    () =>
      executar(async () => {
        const token = pinpad.token;
        if (!token || !pinpad.conectado) return void toast.error("TEF não inicializado. Aguarde ou reconecte.");
        if (!vendaAberta) return void toast.error("Nenhuma venda aberta para registrar o pagamento.");
        if (!pinpad.contexto.codigoLoja) return void toast.error("Dados da loja não disponíveis.");
        if (!opcao || valorCentavos <= 0 || trocoNaoPermitido) return;
        const n = opcaoParcelada(opcao) ? numeroParcelas : 1;
        if (n <= 0) return;

        const faseAnterior = fase;
        setFase("processando");
        atualizarPainel("processando", "Iniciando transação...");
        const r = await autorizarPagamento(token, montarAutorizacao(valorCentavos, opcao, n), {
          onStatus: (_s, mensagem) => atualizarPainel("processando", mensagem),
        });

        if (!r.ok) {
          setFase(faseAnterior);
          atualizarPainel("erro", r.mensagem);
          toast.error(r.mensagem);
          // Sem resposta final do pinpad, pode ter ficado uma aprovação pendurada: confere.
          if (r.codigo !== "NAO_APROVADA") await verificarPendentes();
          return;
        }

        const { resposta, charge, nsu } = r.dados;
        const centavos = charge.amount ?? valorCentavos;
        setTransacionadoCentavos(centavos);
        toast.success("Pagamento aprovado!");
        atualizarPainel("sucesso", `Aprovado! Autorização: ${charge.authorizationCode ?? ""}`.trim());

        const reg: RegistroTefPendente = {
          versao: 1,
          criadoEm: new Date().toISOString(),
          nsu,
          confirmadoNoAgente: false,
          requisicao: {
            N_ControleCaixa: vendaAberta.n_controlecaixa,
            N_CodigoCupom: vendaAberta.n_codigocupom,
            CodigoLoja: pinpad.contexto.codigoLoja,
            origem_venda: "PDV",
            valor: centavos / 100,
            tef_nsu: nsu,
            tef_cod_autorizacao: charge.authorizationCode ?? "",
            tef_bandeira: charge.brand ?? "",
            tef_tipo_transacao: tipoTransacaoFinalizar(opcao, n),
            tef_qtd_parcelas: charge.installmentNumber || n,
            tef_payload: resposta as Record<string, unknown>,
          },
        };
        // Antes de qualquer outra chamada: o NSU aprovado não pode se perder.
        salvarRegistroPendente(reg);
        setRegistro(reg);
        await confirmarERegistrar(reg, token);
      }),
    [executar, pinpad, vendaAberta, opcao, valorCentavos, trocoNaoPermitido, numeroParcelas, fase, atualizarPainel, verificarPendentes, confirmarERegistrar],
  );

  const continuarOpcao = useCallback(() => {
    if (fase !== "opcao" || !opcao) return;
    if (opcaoParcelada(opcao)) setFase("parcelas");
    else void cobrar();
  }, [fase, opcao, cobrar]);

  const continuarParcelas = useCallback(() => {
    if (fase === "parcelas" && numeroParcelas > 0) void cobrar();
  }, [fase, numeroParcelas, cobrar]);

  // ------------------------------------------------------------------ pendente de registro
  const tentarRegistrarDeNovo = useCallback(
    () =>
      executar(async () => {
        if (!registro) return;
        await confirmarERegistrar(registro, pinpad.token);
      }),
    [executar, registro, pinpad.token, confirmarERegistrar],
  );

  const desfazer = useCallback(
    () =>
      executar(async () => {
        if (!registro) return;
        const token = pinpad.token;
        if (!token || !pinpad.conectado) return void toast.error("Pinpad não conectado. Reconecte para desfazer a transação.");
        setFase("desfazendo");
        const confirmado = registro.confirmadoNoAgente;
        atualizarPainel("processando", confirmado ? "Cancelando a transação no cartão..." : "Desfazendo a transação...");
        const onStatus = (_s: string, m: string) => atualizarPainel("processando", m);
        // Confirmada → cancelamento; ainda não confirmada → reversal (desfazimento).
        const r = confirmado ? await cancelarTransacao(token, registro.nsu, { onStatus }) : await desfazerTransacao(token, registro.nsu, { onStatus });
        await registrarEvento({
          tipo_evento: confirmado ? "CANCELAMENTO" : "DESFAZIMENTO",
          origem: "CHECKOUT",
          sucesso: r.ok,
          tef_nsu: registro.nsu,
          valor: registro.requisicao.valor,
          mensagem: r.ok ? "Transação aprovada desfeita: o pagamento não pôde ser registrado na venda" : r.mensagem,
          N_ControleCaixa: registro.requisicao.N_ControleCaixa,
          N_CodigoCupom: registro.requisicao.N_CodigoCupom,
          tef_payload: { autorizacao: registro.requisicao.tef_payload, resposta: r.ok ? r.dados.resposta : r.resposta },
        });
        if (!r.ok) {
          setFase("pendente-registro");
          atualizarPainel("erro", `Não foi possível desfazer: ${r.mensagem}`);
          toast.error(`Não foi possível desfazer: ${r.mensagem}`);
          return;
        }
        removerRegistroPendente(registro.nsu);
        setRegistro(null);
        setErroRegistro(null);
        setTransacionadoCentavos(0);
        setFase("valor");
        setPrimeiraDigitacao(true);
        atualizarPainel("sucesso", "Transação desfeita. Nenhum valor ficou cobrado no cartão.");
        toast.success("Transação TEF desfeita.");
      }),
    [executar, registro, pinpad.token, pinpad.conectado, atualizarPainel, registrarEvento],
  );

  /** Fecha sem resolver: o registro continua guardado e volta na próxima abertura. */
  const resolverDepois = useCallback(() => {
    if (fase !== "pendente-registro" || ocupado) return;
    toast.warning("Transação aprovada no cartão continua PENDENTE de registro. Ela reaparece ao abrir o Cartão TEF nesta venda.");
    fechar();
  }, [fase, ocupado, fechar]);

  const podeFechar = !ocupado && FASES_LIVRES.includes(fase);

  return {
    pinpad,
    pendentes,
    fase,
    ocupado,
    podeFechar,
    // valores
    valorCentavos,
    valorReais,
    transacionadoCentavos,
    pendenteCentavos,
    trocoCentavos,
    trocoNaoPermitido,
    // passos
    opcao,
    setOpcao,
    parcelas,
    numeroParcelas,
    digitar,
    apagar,
    limpar,
    digitarParcela,
    apagarParcela,
    limparParcelas,
    confirmarValor,
    continuarOpcao,
    continuarParcelas,
    voltar,
    cobrar,
    // pendências
    registro,
    erroRegistro,
    tentarRegistrarDeNovo,
    desfazer,
    resolverDepois,
    verificarPendentes,
  };
}

export type CobrancaTEF = ReturnType<typeof useCobrancaTEF>;
