"use client";

import { PainelValor, ResumoValor } from "@/modules/pagamentos/components/PainelValor";
import type { CartaoPOSWizard } from "../hooks/use-cartao-pos-wizard";
import { ListaSelecionavel } from "./ListaSelecionavel";

interface PassoProps {
  w: CartaoPOSWizard;
  permitirTroco?: string;
  disabled?: boolean;
}

/** Passo 1: valor em centavos (toque ou teclado físico; Enter avança — tratado no diálogo). */
export function StepValor({ w, permitirTroco, disabled }: PassoProps) {
  return (
    <div className="space-y-4">
      <ResumoValor valorCentavos={w.valor.centavos} restanteCentavos={w.estado.restanteCentavos} rotuloValor="Valor cartão" />
      <PainelValor
        valorCentavos={w.valor.centavos}
        destacar={!w.valor.tocado}
        restanteCentavos={w.estado.restanteCentavos}
        permitirTroco={permitirTroco}
        onTecla={w.valor.digitar}
        onApagar={w.valor.apagar}
        onLimpar={w.valor.limpar}
        disabled={disabled}
        rotulo="Valor no cartão"
      />
    </div>
  );
}

/**
 * Passo 2: adquirente (o padrão vem pré-selecionado).
 * Desvio do legado: o seletor "POS/TEF" saiu daqui — este diálogo é só do POS (`TefPos "1"`);
 * o TEF tem o próprio diálogo (602).
 */
export function StepAdquirente({ w }: PassoProps) {
  const { adquirentes } = w.catalogo;
  return (
    <ListaSelecionavel
      itens={adquirentes.data ?? []}
      chave={(a) => a.str_id}
      rotulo={(a) => a.str_adquirente}
      destaque={(a) => (a.str_padrao === "S" ? "padrão" : null)}
      selecionado={w.estado.adquirente?.str_id ?? null}
      onEscolher={(a, avancar) => {
        w.escolherAdquirente(a);
        if (avancar) w.avancar({ adquirente: a });
      }}
      onVoltar={w.voltar}
      carregando={adquirentes.isLoading}
      vazio="Nenhum adquirente cadastrado."
      rotuloFiltro="Buscar adquirente"
    />
  );
}

/** Passo 3: bandeira do adquirente (única → escolhida sozinha). */
export function StepBandeira({ w }: PassoProps) {
  const { bandeiras } = w.catalogo;
  return (
    <ListaSelecionavel
      itens={bandeiras.data ?? []}
      chave={(b) => b.n_codigoopcartao}
      rotulo={(b) => b.str_descricao}
      selecionado={w.estado.bandeira?.n_codigoopcartao ?? null}
      onEscolher={(b, avancar) => {
        w.escolherBandeira(b);
        if (avancar) w.avancar({ bandeira: b });
      }}
      onVoltar={w.voltar}
      carregando={bandeiras.isLoading}
      vazio="Nenhuma bandeira para este adquirente."
      rotuloFiltro="Buscar bandeira"
    />
  );
}
