"use client";

import { Check, ChevronLeft, ChevronRight, DollarSign, Loader2, MapPin, MessageSquare, Phone, Truck, User, Users, type LucideIcon } from "lucide-react";
import { formatCentavos } from "@/shared/format";
import { Button } from "@/shared/ui/primitives/button";
import { cn } from "@/shared/ui/cn";
import { ROTULO_PASSO, type EnderecoDelivery, type EntregaDelivery, type PassoDelivery } from "../lib/delivery";

const ICONE: Record<PassoDelivery, LucideIcon> = {
  valor: DollarSign,
  telefone: Phone,
  cliente: Users,
  endereco: MapPin,
  entrega: Truck,
  observacao: MessageSquare,
};

export function DeliveryStepper({ passos, indice }: { passos: PassoDelivery[]; indice: number }) {
  return (
    <ol className="flex items-center justify-center gap-1" aria-label="Passos do delivery">
      {passos.map((p, i) => {
        const Icone = i < indice ? Check : ICONE[p];
        return (
          <li key={p} className="flex items-center gap-1" aria-current={i === indice ? "step" : undefined}>
            <div
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
                i === indice && "border-primary bg-primary/15 text-primary",
                i < indice && "border-success/50 bg-success/10 text-success",
                i > indice && "border-border text-muted-foreground",
              )}
            >
              <Icone className="h-3.5 w-3.5" />
              {ROTULO_PASSO[p]}
            </div>
            {i < passos.length - 1 && <div className="h-px w-3 bg-border" />}
          </li>
        );
      })}
    </ol>
  );
}

interface DeliveryResumoProps {
  passoIndice: number;
  passos: PassoDelivery[];
  valorCentavos: number;
  telefone: string;
  endereco: EnderecoDelivery;
  entrega: EntregaDelivery;
  nomeMotoboy?: string;
}

/** Linha com o que já foi preenchido nos passos anteriores. */
export function DeliveryResumo({ passoIndice, passos, valorCentavos, telefone, endereco, entrega, nomeMotoboy }: DeliveryResumoProps) {
  const passou = (p: PassoDelivery) => passos.indexOf(p) > -1 && passos.indexOf(p) < passoIndice;
  const itens: { icone: LucideIcon; texto: string }[] = [];
  if (passou("valor")) itens.push({ icone: DollarSign, texto: `R$ ${formatCentavos(valorCentavos)}` });
  if (passou("telefone") && telefone) itens.push({ icone: Phone, texto: telefone });
  if (passou("endereco") && endereco.nome) itens.push({ icone: User, texto: endereco.nome });
  if (passou("endereco") && endereco.endereco) itens.push({ icone: MapPin, texto: `${endereco.endereco}, ${endereco.numero} - ${endereco.bairro}` });
  if (passou("entrega")) {
    itens.push({ icone: Truck, texto: `Taxa R$ ${formatCentavos(entrega.taxaCentavos)}` });
    if (entrega.forma) itens.push({ icone: DollarSign, texto: entrega.forma.descricao });
    if (nomeMotoboy) itens.push({ icone: User, texto: nomeMotoboy });
  }
  if (itens.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 rounded-lg border border-border bg-background/40 p-2 text-xs" data-testid="resumo-delivery">
      {itens.map(({ icone: Icone, texto }, i) => (
        <span key={i} className="flex max-w-[220px] items-center gap-1 truncate">
          <Icone className="h-3 w-3 shrink-0 text-primary" />
          <span className="truncate font-medium">{texto}</span>
        </span>
      ))}
    </div>
  );
}

interface NavegacaoPassoProps {
  onVoltar?: () => void;
  onAvancar: () => void;
  rotuloAvancar?: string;
  confirmar?: boolean;
  carregando?: boolean;
  desabilitarAvancar?: boolean;
}

/** Rodapé Voltar / Próximo (ou Confirmar no último passo). */
export function NavegacaoPasso({ onVoltar, onAvancar, rotuloAvancar = "Próximo", confirmar, carregando, desabilitarAvancar }: NavegacaoPassoProps) {
  return (
    <div className="flex gap-3 border-t border-border pt-4">
      {onVoltar && (
        <Button type="button" variant="outline" className="h-12 flex-1 text-base" onClick={onVoltar} disabled={carregando}>
          <ChevronLeft className="h-5 w-5" /> Voltar
        </Button>
      )}
      <Button
        type="button"
        className={cn("h-12 flex-1 text-base", confirmar && "bg-success text-success-foreground hover:bg-success/90")}
        onClick={onAvancar}
        disabled={carregando || desabilitarAvancar}
      >
        {carregando ? <Loader2 className="h-5 w-5 animate-spin" /> : confirmar ? <Check className="h-5 w-5" /> : null}
        {rotuloAvancar}
        {!confirmar && !carregando && <ChevronRight className="h-5 w-5" />}
      </Button>
    </div>
  );
}
