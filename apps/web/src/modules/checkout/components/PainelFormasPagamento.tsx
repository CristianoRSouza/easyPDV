"use client";

import { useState } from "react";
import { Banknote, BadgeCheck, ChevronDown, CircleDollarSign, CreditCard, Eye, EyeOff, FileText, HandCoins, QrCode, RefreshCw, Settings, Star, Ticket, Truck, type LucideIcon } from "lucide-react";
import type { FormaPagamento } from "@/modules/pagamentos/api/tipos";
import { usePreferenciasFormas } from "@/modules/pagamentos/hooks/use-formas-pagamento";
import { ATALHO_DA_FORMA, COD_FORMA, capitalizarPalavras, classificarFormas } from "@/modules/pagamentos/lib/formas";
import { formatCentavos } from "@/shared/format";
import { Button } from "@/shared/ui/primitives/button";
import { ScrollArea } from "@/shared/ui/primitives/scroll-area";
import { cn } from "@/shared/ui/cn";

/** Ícone pelo texto da forma (mesma heurística do legado). */
export function iconeDaForma(f: FormaPagamento): LucideIcon {
  if (f.codigoFormaPagto === COD_FORMA.CARTAO_POS || f.codigoFormaPagto === COD_FORMA.CARTAO_TEF) return CreditCard;
  if (f.codigoFormaPagto === COD_FORMA.DELIVERY || f.codigoFormaPagto === COD_FORMA.RECEBER_NA_ENTREGA) return Truck;
  const d = f.descricao.toLowerCase();
  if (/vale|ticket|voucher/.test(d)) return Ticket;
  if (/crédito|credito/.test(d)) return CreditCard;
  if (/débito|debito/.test(d)) return BadgeCheck;
  if (/fiado|prazo|crediário|crediario/.test(d)) return HandCoins;
  if (d.includes("cheque")) return FileText;
  if (/dinheiro|espécie|especie/.test(d)) return Banknote;
  if (d.includes("pix")) return QrCode;
  return CircleDollarSign;
}

interface PainelFormasPagamentoProps {
  formas: FormaPagamento[];
  restanteCentavos: number;
  desabilitado: boolean;
  onSelecionar: (forma: FormaPagamento, rapido?: boolean) => void;
}

/** Coluna esquerda: Dinheiro fixo, favoritos, demais e escondidos; modo edição de preferências. */
export function PainelFormasPagamento({ formas, restanteCentavos, desabilitado, onSelecionar }: PainelFormasPagamentoProps) {
  const [modoEdicao, setModoEdicao] = useState(false);
  const [escondidosAbertos, setEscondidosAbertos] = useState(false);
  const prefs = usePreferenciasFormas(formas);
  const { dinheiro, favoritos, normais, escondidos } = classificarFormas(formas);
  const temRestante = restanteCentavos > 0;

  const item = (f: FormaPagamento, fav = false) => (
    <ItemForma
      key={f.codigoFormaPagto}
      forma={f}
      favorito={fav}
      modoEdicao={modoEdicao}
      desabilitado={desabilitado || !temRestante}
      mostrarRestante={temRestante && !modoEdicao}
      restanteCentavos={restanteCentavos}
      onSelecionar={onSelecionar}
      onFavoritar={() => prefs.alternarFavorito(f)}
      onEsconder={() => prefs.alternarEscondido(f)}
      salvando={prefs.salvando}
    />
  );

  return (
    <section className="flex min-h-0 flex-col rounded-xl border border-border bg-card p-3" aria-label="Formas de pagamento">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-heading text-sm font-semibold">Pagamento</h2>
        <div className="flex items-center gap-1">
          {modoEdicao && (
            <Button variant="ghost" size="sm" className="h-6 px-2 text-[10px] text-muted-foreground hover:text-primary" onClick={prefs.restaurarPadrao} disabled={prefs.salvando}>
              <RefreshCw className="mr-1 h-3 w-3" /> Padrão
            </Button>
          )}
          <Button variant="ghost" size="icon" className={cn("h-6 w-6", modoEdicao ? "bg-primary/10 text-primary" : "text-muted-foreground")} aria-pressed={modoEdicao} aria-label={modoEdicao ? "Sair do modo edição" : "Configurar favoritos"} onClick={() => setModoEdicao((v) => !v)}>
            <Settings className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-1.5 pr-2">
          {dinheiro && item(dinheiro)}
          {favoritos.length > 0 && <Separador rotulo="Favoritos" destaque />}
          {favoritos.map((f) => item(f, true))}
          {favoritos.length > 0 && normais.length > 0 && <Separador rotulo="Outras" />}
          {normais.map((f) => item(f))}
          {escondidos.length > 0 && (
            <div className="pt-2">
              <Button variant="ghost" className="h-8 w-full justify-between text-xs text-muted-foreground hover:text-foreground" aria-expanded={escondidosAbertos || modoEdicao} onClick={() => setEscondidosAbertos((v) => !v)}>
                <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider">
                  <EyeOff className="h-3 w-3" /> Escondidos ({escondidos.length})
                </span>
                <ChevronDown className={cn("h-3 w-3 transition-transform", (escondidosAbertos || modoEdicao) && "rotate-180")} />
              </Button>
              {(escondidosAbertos || modoEdicao) && <div className="mt-1 space-y-1.5">{escondidos.map((f) => item(f))}</div>}
            </div>
          )}
        </div>
      </ScrollArea>
    </section>
  );
}

function Separador({ rotulo, destaque }: { rotulo: string; destaque?: boolean }) {
  return (
    <div className="mt-2 flex items-center gap-2 py-1.5">
      {destaque && <Star className="h-3 w-3 fill-warning text-warning" />}
      <span className={cn("text-[10px] font-semibold uppercase tracking-wider", destaque ? "text-warning" : "text-muted-foreground")}>{rotulo}</span>
      <div className={cn("h-px flex-1", destaque ? "bg-warning/30" : "bg-border")} />
    </div>
  );
}

interface ItemFormaProps {
  forma: FormaPagamento;
  favorito: boolean;
  modoEdicao: boolean;
  desabilitado: boolean;
  mostrarRestante: boolean;
  restanteCentavos: number;
  salvando: boolean;
  onSelecionar: (f: FormaPagamento, rapido?: boolean) => void;
  onFavoritar: () => void;
  onEsconder: () => void;
}

function ItemForma({ forma: f, favorito, modoEdicao, desabilitado, mostrarRestante, restanteCentavos, salvando, onSelecionar, onFavoritar, onEsconder }: ItemFormaProps) {
  const Icone = iconeDaForma(f);
  const atalho = ATALHO_DA_FORMA[f.codigoFormaPagto];
  const rotulo = `${capitalizarPalavras(f.descricao)} (${f.codigoFormaPagto})`;
  return (
    <div className="flex gap-1">
      {modoEdicao && f.codigoFormaPagto !== COD_FORMA.DINHEIRO && (
        <div className="flex gap-0.5">
          <Button variant="ghost" size="icon" className={cn("h-9 w-6 p-0", f.favorito === "S" ? "text-warning" : "text-muted-foreground hover:text-warning")} disabled={salvando} aria-label={f.favorito === "S" ? `Remover favorito ${rotulo}` : `Favoritar ${rotulo}`} onClick={onFavoritar}>
            <Star className={cn("h-3 w-3", f.favorito === "S" && "fill-warning")} />
          </Button>
          <Button variant="ghost" size="icon" className={cn("h-9 w-6 p-0", f.escondido === "S" ? "text-destructive" : "text-muted-foreground hover:text-destructive")} disabled={salvando} aria-label={f.escondido === "S" ? `Mostrar ${rotulo}` : `Esconder ${rotulo}`} onClick={onEsconder}>
            {f.escondido === "S" ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
          </Button>
        </div>
      )}
      <Button
        variant="outline"
        className={cn("group h-11 flex-1 justify-start gap-1.5 px-2 text-xs hover:border-primary hover:bg-primary hover:text-primary-foreground", favorito && "border-warning/50 bg-warning/5")}
        disabled={desabilitado}
        onClick={() => onSelecionar(f)}
      >
        {favorito && !modoEdicao && <Star className="h-3 w-3 flex-shrink-0 fill-warning text-warning" />}
        <Icone className="h-3.5 w-3.5 flex-shrink-0 text-primary group-hover:text-primary-foreground" />
        <span className="flex-1 truncate text-left font-medium">{rotulo}</span>
        {atalho && <kbd className="ml-auto rounded border border-border/50 bg-muted/50 px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground group-hover:text-primary-foreground">{atalho}</kbd>}
      </Button>
      {mostrarRestante && (
        <Button className="h-11 w-11 flex-shrink-0 p-0 text-[10px] font-bold" disabled={desabilitado} aria-label={`Pagar restante (R$ ${formatCentavos(restanteCentavos)}) com ${rotulo}`} title={`Pagar restante (R$ ${formatCentavos(restanteCentavos)})`} onClick={() => onSelecionar(f, true)}>
          R
        </Button>
      )}
    </div>
  );
}
