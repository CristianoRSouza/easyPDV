"use client";

import { forwardRef } from "react";
import { Building2, FileText, Info, MapPin, Phone, ShieldAlert, ShieldBan, ShieldCheck, ShieldX, Store, User } from "lucide-react";
import type { ClienteConsulta } from "@easypdv/shared";
import { cn } from "@/shared/ui/cn";
import { formatarCep, formatarDocumento, formatarTelefone, statusCredito, type TomStatus } from "../lib/cliente";

const ICONE_STATUS = { L: ShieldCheck, N: ShieldAlert, B: ShieldBan, I: ShieldX } as const;
const COR: Record<TomStatus, string> = {
  success: "border-success/40 bg-success/10 text-success",
  warning: "border-warning/40 bg-warning/10 text-warning",
  destructive: "border-destructive/40 bg-destructive/10 text-destructive",
  muted: "border-border bg-muted text-muted-foreground",
};

interface CartaoClienteProps {
  cliente: ClienteConsulta;
  selecionado: boolean;
  onEscolher: () => void;
  onFoco: () => void;
}

/** Um resultado da busca de cliente (cartão do `CustomerSearchDialog` legado). */
export const CartaoCliente = forwardRef<HTMLButtonElement, CartaoClienteProps>(function CartaoCliente(
  { cliente: c, selecionado, onEscolher, onFoco },
  ref,
) {
  const status = statusCredito(c.status_credito);
  const IconeStatus = c.status_credito ? ICONE_STATUS[c.status_credito as keyof typeof ICONE_STATUS] : undefined;
  const juridico = c.fisico_juridico === "J";
  const fone = c.fone1 || c.fone2 || c.fone3;
  const endereco = [c.endereco, c.end_numero, c.bairro, c.cidade && `${c.cidade}/${c.estado}`, formatarCep(c.cep)].filter((s) => s && s.trim()).join(", ");

  return (
    <button
      ref={ref}
      type="button"
      role="option"
      aria-selected={selecionado}
      onClick={onEscolher}
      onMouseEnter={onFoco}
      className={cn(
        "w-full rounded-xl border p-3 text-left transition-colors",
        selecionado ? "border-primary bg-primary/10 ring-1 ring-primary/40" : "border-border bg-card/60 hover:border-primary/40",
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15">
          {juridico ? <Building2 className="h-4 w-4 text-primary" /> : <User className="h-4 w-4 text-primary" />}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-muted-foreground">{c.codigo_cliente}</span>
            <span className="truncate font-semibold">{c.razao_nome}</span>
            {status && (
              <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium", COR[status.tom])}>
                {IconeStatus && <IconeStatus className="h-3 w-3" />}
                {status.rotulo}
              </span>
            )}
          </div>
          {c.fantasia_conjunta && c.fantasia_conjunta !== c.razao_nome && (
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Store className="h-3 w-3" /> {c.fantasia_conjunta}
            </p>
          )}
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {c.cnpj_cpf && (
              <span className="flex items-center gap-1">
                <FileText className="h-3 w-3" /> {formatarDocumento(c.cnpj_cpf)}
              </span>
            )}
            {fone?.trim() && (
              <span className="flex items-center gap-1">
                <Phone className="h-3 w-3" /> {formatarTelefone(fone)}
              </span>
            )}
            {!!c.deconto_a_vista && <span>Desc. à vista: {c.deconto_a_vista}%</span>}
            {!!c.deconto_a_prazo && <span>Desc. a prazo: {c.deconto_a_prazo}%</span>}
            {c.credito !== undefined && c.credito !== "" && <span>Crédito: {String(c.credito)}</span>}
            {c.cliente_desde && <span>Cliente desde: {c.cliente_desde}</span>}
          </div>
          {endereco && (
            <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
              <MapPin className="h-3 w-3 shrink-0" /> {endereco}
            </p>
          )}
          {c.obs && (
            <p className="flex items-start gap-1 rounded-md border border-warning/30 bg-warning/10 px-2 py-1 text-xs text-warning">
              <Info className="mt-0.5 h-3 w-3 shrink-0" /> {c.obs}
            </p>
          )}
        </div>
      </div>
    </button>
  );
});
