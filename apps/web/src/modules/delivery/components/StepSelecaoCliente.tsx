"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import { MapPin, Plus, User } from "lucide-react";
import type { ClienteTelefone } from "../api/delivery-api";
import { NavegacaoPasso } from "./DeliveryStepper";

interface StepSelecaoClienteProps {
  clientes: ClienteTelefone[];
  onSelecionar: (c: ClienteTelefone) => void;
  onNenhum: () => void;
  onVoltar: () => void;
}

const classeCartao =
  "flex w-full items-start gap-3 rounded-xl border border-border bg-background/40 p-3 text-left transition-colors hover:border-primary/50 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Passo "Cliente": vários cadastros para o telefone. Setas ↑/↓ navegam, Enter escolhe. */
export function StepSelecaoCliente({ clientes, onSelecionar, onNenhum, onVoltar }: StepSelecaoClienteProps) {
  const lista = useRef<HTMLDivElement>(null);
  useEffect(() => {
    lista.current?.querySelector("button")?.focus();
  }, []);

  const navegar = (e: KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const botoes = Array.from(lista.current?.querySelectorAll("button") ?? []);
    const atual = botoes.indexOf(document.activeElement as HTMLButtonElement);
    const proximo = e.key === "ArrowDown" ? Math.min(atual + 1, botoes.length - 1) : Math.max(atual - 1, 0);
    botoes[proximo]?.focus();
  };

  return (
    <div className="space-y-4">
      <div className="text-center">
        <h3 className="font-heading text-lg font-semibold">Selecionar cliente</h3>
        <p className="text-sm text-muted-foreground">{clientes.length} cadastros encontrados para este telefone</p>
      </div>
      <div ref={lista} className="max-h-72 space-y-2 overflow-y-auto pr-1" onKeyDown={navegar}>
        {clientes.map((c, i) => (
          <button key={`${c.codigoCliente}-${i}`} type="button" className={classeCartao} onClick={() => onSelecionar(c)}>
            <User className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                {c.codigoCliente} - {c.nome}
              </span>
              <span className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                <MapPin className="h-3 w-3" /> {c.endereco}, {c.numero} - {c.bairro} · {c.cidade}/{c.estado}
              </span>
            </span>
          </button>
        ))}
        <button type="button" className={classeCartao} onClick={onNenhum}>
          <Plus className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <span className="font-semibold">Nenhum destes clientes ou endereços</span>
        </button>
      </div>
      <NavegacaoPasso onVoltar={onVoltar} onAvancar={onNenhum} rotuloAvancar="Cadastrar novo" />
    </div>
  );
}
