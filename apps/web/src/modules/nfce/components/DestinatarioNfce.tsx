"use client";

import { forwardRef } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { TecladoNumerico } from "@/shared/ui/TecladoNumerico";
import { cn } from "@/shared/ui/cn";
import { mascararCpfCnpj, soDigitos, validarCPFouCNPJ } from "../lib/documento";
import type { FormularioNfce } from "../lib/formulario";

interface DestinatarioNfceProps {
  form: FormularioNfce;
  alterar: <K extends keyof FormularioNfce>(campo: K, valor: FormularioNfce[K]) => void;
  buscando: boolean;
  disabled?: boolean;
}

/** CPF/CNPJ (com teclado de toque), nome e e-mail do destinatário. */
export const DestinatarioNfce = forwardRef<HTMLInputElement, DestinatarioNfceProps>(function DestinatarioNfce({ form, alterar, buscando, disabled }, ref) {
  const digitos = soDigitos(form.cpfCnpj);
  const completo = digitos.length === 11 || digitos.length === 14;
  const valido = completo ? validarCPFouCNPJ(digitos) : null;
  const definirDoc = (d: string) => alterar("cpfCnpj", d.slice(0, 14));

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_16rem]">
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="nfce-documento" className="font-heading text-lg font-semibold text-primary">
            CPF / CNPJ na nota
          </Label>
          <div className="relative">
            <Input
              id="nfce-documento"
              ref={ref}
              inputMode="numeric"
              autoComplete="off"
              placeholder="000.000.000-00 ou 00.000.000/0000-00"
              value={mascararCpfCnpj(form.cpfCnpj)}
              onChange={(e) => definirDoc(soDigitos(e.target.value))}
              disabled={disabled}
              className={cn(
                "h-14 pr-10 font-heading text-2xl font-bold",
                valido === true && "border-success focus-visible:ring-success",
                valido === false && "border-destructive focus-visible:ring-destructive",
              )}
              aria-invalid={valido === false}
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2">
              {buscando ? (
                <Loader2 className="h-5 w-5 animate-spin text-primary" aria-label="Buscando cliente" />
              ) : valido === true ? (
                <CheckCircle2 className="h-5 w-5 text-success" aria-label="Documento válido" />
              ) : valido === false ? (
                <XCircle className="h-5 w-5 text-destructive" aria-label="Documento inválido" />
              ) : null}
            </span>
          </div>
          {valido === false && <p className="text-sm text-destructive">CPF/CNPJ inválido.</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="nfce-nome">Nome do cliente</Label>
          <Input id="nfce-nome" value={form.nomeCliente} onChange={(e) => alterar("nomeCliente", e.target.value)} placeholder="Nome completo" disabled={disabled} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="nfce-email">E-mail para envio do XML</Label>
          <Input id="nfce-email" type="email" value={form.email} onChange={(e) => alterar("email", e.target.value)} placeholder="cliente@email.com" disabled={disabled} />
        </div>
      </div>
      <TecladoNumerico
        onTecla={(t) => definirDoc(digitos + t)}
        onApagar={() => definirDoc(digitos.slice(0, -1))}
        onLimpar={() => definirDoc("")}
        disabled={disabled}
      />
    </div>
  );
});
