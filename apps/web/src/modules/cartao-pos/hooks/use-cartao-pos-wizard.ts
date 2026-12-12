"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { AdquirenteCartao, OperadoraCartao } from "@easypdv/shared";
import { useValorCentavos } from "@/modules/pagamentos/hooks/use-valor-centavos";
import { ajustarOpcao, ehParcelado, type OpcaoPagamentoPOS } from "../lib/opcoes";
import { montarConfirmacao, passoAnterior, primeiroErro, proximoPasso, validarPasso, type EstadoPOS, type PassoPOS } from "../lib/wizard";
import type { CartaoPOSConfirmacao } from "../components/CartaoPOSDialog";
import { useCartaoPOSCatalogo } from "./use-cartao-pos-catalogo";

interface Params {
  aberto: boolean;
  restanteCentavos: number;
  permitirTroco?: string;
  onConfirmar: (dados: CartaoPOSConfirmacao) => void | Promise<void>;
}

/** Estado e navegação do wizard de 6 passos do Cartão POS (porta do `CartaoPOSDialog` legado). */
export function useCartaoPOSWizard({ aberto, restanteCentavos, permitirTroco, onConfirmar }: Params) {
  const valor = useValorCentavos(restanteCentavos, aberto);
  const [passo, setPasso] = useState<PassoPOS>(1);
  const [adquirente, setAdquirente] = useState<AdquirenteCartao | null>(null);
  const [bandeira, setBandeira] = useState<OperadoraCartao | null>(null);
  const [opcao, setOpcao] = useState<OpcaoPagamentoPOS>("CREDITO");
  const [parcelas, setParcelas] = useState(1);
  const [cvDocNsu, setCvDocNsu] = useState("");
  const [autorizacao, setAutorizacao] = useState("");

  const catalogo = useCartaoPOSCatalogo({ aberto, adquirenteId: adquirente?.str_id ?? null, bandeiraId: bandeira?.n_codigoopcartao ?? null, opcao });

  // Cada abertura começa do zero, como o reset do legado ao fechar.
  useEffect(() => {
    if (!aberto) return;
    /* eslint-disable react-hooks/set-state-in-effect -- reinicia o wizard a cada abertura */
    setPasso(1);
    setAdquirente(null);
    setBandeira(null);
    setOpcao("CREDITO");
    setParcelas(1);
    setCvDocNsu("");
    setAutorizacao("");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [aberto]);

  // Pré-seleciona o adquirente padrão (`str_padrao = "S"`).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- seleção derivada do catálogo
    if (aberto && !adquirente && catalogo.adquirentePadrao) setAdquirente(catalogo.adquirentePadrao);
  }, [aberto, adquirente, catalogo.adquirentePadrao]);

  // Bandeira única é escolhida sozinha.
  const listaBandeiras = catalogo.bandeiras.data;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- seleção derivada do catálogo
    if (!bandeira && listaBandeiras?.length === 1) setBandeira(listaBandeiras[0] ?? null);
  }, [bandeira, listaBandeiras]);

  // Opção indisponível no plano → primeira disponível.
  useEffect(() => {
    const ajustada = ajustarOpcao(opcao, catalogo.opcoes);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opção derivada do plano
    if (ajustada !== opcao) setOpcao(ajustada);
  }, [catalogo.opcoes, opcao]);

  const estado: EstadoPOS = {
    valorCentavos: valor.centavos,
    restanteCentavos,
    permitirTroco,
    adquirente,
    bandeira,
    opcao,
    parcelas,
    cvDocNsu,
    autorizacao,
  };

  const escolherAdquirente = (a: AdquirenteCartao) => {
    // Bandeira e plano dependem do adquirente: trocar o adquirente limpa a bandeira.
    if (adquirente?.str_id !== a.str_id) setBandeira(null);
    setAdquirente(a);
  };

  const escolherOpcao = useCallback((o: OpcaoPagamentoPOS) => {
    setOpcao(o);
    // À vista = 1 parcela; parcelado força a escolha (0), como no legado.
    setParcelas(ehParcelado(o) ? 0 : 1);
  }, []);

  /** Avança; `sobrescrever` permite escolher e avançar no mesmo clique/Enter. */
  const avancar = (sobrescrever?: Partial<EstadoPOS>) => {
    const e = { ...estado, ...sobrescrever };
    const erro = validarPasso(passo, e);
    if (erro) {
      toast.error(erro);
      return;
    }
    if (passo === 6) {
      void confirmar(e);
      return;
    }
    setPasso(proximoPasso(passo, e.opcao));
  };

  const voltar = () => setPasso((p) => passoAnterior(p, opcao));

  const confirmar = async (e: EstadoPOS = estado) => {
    const erro = primeiroErro(e);
    if (erro) {
      toast.error(erro.mensagem);
      setPasso(erro.passo);
      return;
    }
    await onConfirmar(montarConfirmacao(e));
  };

  return {
    passo,
    estado,
    valor,
    catalogo,
    escolherAdquirente,
    escolherBandeira: setBandeira,
    escolherOpcao,
    escolherParcelas: setParcelas,
    setCvDocNsu,
    setAutorizacao,
    avancar,
    voltar,
    confirmar,
  };
}

export type CartaoPOSWizard = ReturnType<typeof useCartaoPOSWizard>;
