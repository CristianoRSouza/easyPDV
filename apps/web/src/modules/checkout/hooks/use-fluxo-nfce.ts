"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import {
  cancelarNfce,
  emitirNfce,
  imprimirNfce,
  validarNcm,
  verificarNfce,
  type DadosFormularioNfce,
  type DadosNfceEmitida,
  type NfceEmitida,
  type PendenciasNcm,
} from "@/modules/nfce/api/nfce-api";
import { ApiError } from "@/shared/http/api-error";

/** Mesmo texto que a API devolve (decisoes.md item 5; o shared só exporta tipos para o web). */
export const MSG_NFCE_EMITIDA = "NFC-e emitida com sucesso.";

export type EtapaNfce = "verificando" | "validar-ncm" | "emitir" | "sucesso" | "ja-emitida" | null;

interface Opcoes {
  nControleCaixa: number;
  nCodigoCupom: number;
  codigoLoja: number;
  /** Terminal da sessão (o legado lia de `caixaData` no localStorage). */
  codigoTerminal: number;
  /** O fluxo acabou (nota emitida/impressa, já emitida tratada ou "concluir sem nota"). */
  onFim: () => void;
}

const erroDe = (e: unknown, padrao: string) =>
  e instanceof ApiError && e.code === "api_timeout" ? "A SEFAZ não respondeu a tempo. Verifique a nota antes de emitir de novo." : e instanceof Error ? e.message : padrao;

/** verificar → validar NCM → emitir → sucesso/imprimir; já emitida → imprimir/cancelar. */
export function useFluxoNFCe({ nControleCaixa, nCodigoCupom, codigoLoja, codigoTerminal, onFim }: Opcoes) {
  const [etapa, setEtapa] = useState<EtapaNfce>(null);
  const [emitindo, setEmitindo] = useState(false);
  const [imprimindo, setImprimindo] = useState(false);
  const [alertaCertificado, setAlertaCertificado] = useState<string | null>(null);
  const [pendencias, setPendencias] = useState<PendenciasNcm | null>(null);
  const [jaEmitida, setJaEmitida] = useState<DadosNfceEmitida | null>(null);
  const [emitida, setEmitida] = useState<NfceEmitida | null>(null);
  const chave = { n_controlecaixa: nControleCaixa, n_codigocupom: nCodigoCupom, codigo_loja: codigoLoja, codigo_terminal: codigoTerminal };

  const fim = useCallback(() => {
    setEtapa(null);
    onFim();
  }, [onFim]);

  const iniciar = async () => {
    setEtapa("verificando");
    try {
      const v = await verificarNfce(chave);
      if (!v?.success) {
        if (v?.statusCode === 403) toast.error("Certificado Digital Vencido", { description: v.msgErro || "O certificado digital está vencido. Entre em contato com o suporte.", duration: 10_000 });
        else toast.error("Erro na verificação", { description: v?.msgErro || "Não foi possível verificar o status da NFC-e" });
        setEtapa(null);
        return;
      }
      if (v.data.ja_emitida) {
        setJaEmitida(v.data);
        setEtapa("ja-emitida");
        return;
      }
      setAlertaCertificado(v.data.alerta_certificado || null);
      const ncm = await validarNcm({ ...chave, n_controleorcamento: 0, n_codigoorcamento: 0 });
      if (ncm?.data?.tem_pendencias) {
        setPendencias(ncm.data);
        setEtapa("validar-ncm");
      } else setEtapa("emitir");
    } catch (e) {
      toast.error("Erro", { description: erroDe(e, "Não foi possível verificar o status da NFC-e") });
      setEtapa(null);
    }
  };

  const emitir = async (dados: DadosFormularioNfce) => {
    if (emitindo) return;
    setEmitindo(true);
    try {
      // Correção do legado: `cod_terminal` = terminal da sessão (o legado usava o do caixa salvo no navegador).
      const r = await emitirNfce({ ...dados, n_controlecaixa: nControleCaixa, n_codigocupom: nCodigoCupom, cod_terminal: codigoTerminal, codigo_loja: codigoLoja, fp_cupom_especial: 0 });
      if (!r?.success) {
        toast.error("Erro ao emitir NFC-e", { description: r?.msgErro || r?.erro || "Erro desconhecido", duration: 10_000 });
        return;
      }
      if (r.data.msg === MSG_NFCE_EMITIDA && r.data.tipo_impressao === "nenhuma") {
        setEmitida(r.data);
        setEtapa("sucesso");
        return;
      }
      toast.success("NFC-e emitida com sucesso!", { description: r.data.msg || "A nota fiscal foi emitida." });
      fim();
    } catch (e) {
      toast.error("Erro ao emitir NFC-e", { description: erroDe(e, "Erro ao comunicar com o servidor"), duration: 10_000 });
    } finally {
      setEmitindo(false);
    }
  };

  const imprimir = async (tipo: "completa" | "resumida" = "completa") => {
    setImprimindo(true);
    try {
      const r = await imprimirNfce({ ...chave, tipo_impressao: tipo });
      if (r?.success) {
        toast.success("Cupom enviado para impressão", { description: r.data?.msg || "O cupom foi enviado para a impressora." });
        return true;
      }
      toast.error("Erro ao imprimir", { description: r?.msgErro || r?.erro || "Não foi possível imprimir o cupom" });
    } catch (e) {
      toast.error("Erro ao imprimir", { description: erroDe(e, "Não foi possível conectar ao servidor") });
    } finally {
      setImprimindo(false);
    }
    return false;
  };

  /** Correção do legado: reimprimia com o tipo "nenhuma" da emissão; aqui imprime a completa. */
  const imprimirEmitida = async () => {
    if (await imprimir("completa")) fim();
  };

  const cancelarJaEmitida = async (justificativa: string) => {
    try {
      const r = await cancelarNfce({ ...chave, justificativa });
      if (r?.success) {
        toast.success("NFC-e cancelada com sucesso", { description: r.data?.msg || "A NFC-e foi cancelada." });
        fim();
        return true;
      }
      toast.error("Erro ao cancelar NFC-e", { description: r?.msgErro || r?.error || "Não foi possível cancelar a NFC-e" });
    } catch (e) {
      toast.error("Erro ao cancelar NFC-e", { description: erroDe(e, "Não foi possível conectar ao servidor") });
    }
    return false;
  };

  return {
    etapa,
    emitindo,
    imprimindo,
    alertaCertificado,
    pendencias,
    jaEmitida,
    emitida,
    iniciar,
    emitir,
    seguirParaEmissao: () => setEtapa("emitir"),
    /** Fecha um diálogo sem concluir: volta ao Checkout (a venda já está finalizada). */
    interromper: () => setEtapa(null),
    imprimirEmitida,
    imprimirJaEmitida: () => void imprimir("completa"),
    cancelarJaEmitida,
    fim,
  };
}
