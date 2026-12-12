"use client";

import type { ReactNode } from "react";
import { UfCidadeSelect, type CidadeEscolhida } from "@/modules/delivery/components/UfCidadeSelect";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { mascararCep } from "../lib/documento";
import type { FormularioNfce } from "../lib/formulario";

interface EnderecoEntregaNfceProps {
  form: FormularioNfce;
  alterar: <K extends keyof FormularioNfce>(campo: K, valor: FormularioNfce[K]) => void;
  definirUf: (uf: string) => void;
  definirCidade: (c: CidadeEscolhida | null) => void;
  cidadePreferida: string;
  disabled?: boolean;
}

/** "Incluir endereço de entrega no cupom" + campos do endereço (UF/cidade compartilhados com o Delivery). */
export function EnderecoEntregaNfce({ form, alterar, definirUf, definirCidade, cidadePreferida, disabled }: EnderecoEntregaNfceProps) {
  const off = disabled || !form.incluirEndereco;
  return (
    <div className="space-y-3 rounded-xl border border-border bg-background/40 p-4">
      <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          className="h-4 w-4 accent-primary"
          checked={form.incluirEndereco}
          onChange={(e) => alterar("incluirEndereco", e.target.checked)}
          disabled={disabled}
        />
        Incluir endereço de entrega no cupom
      </label>
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <Campo id="nfce-endereco" rotulo="Endereço">
          <Input id="nfce-endereco" value={form.endereco} onChange={(e) => alterar("endereco", e.target.value)} placeholder="Rua, Avenida..." disabled={off} />
        </Campo>
        <Campo id="nfce-numero" rotulo="Número">
          <Input id="nfce-numero" value={form.numero} onChange={(e) => alterar("numero", e.target.value)} disabled={off} />
        </Campo>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Campo id="nfce-bairro" rotulo="Bairro">
          <Input id="nfce-bairro" value={form.bairro} onChange={(e) => alterar("bairro", e.target.value)} disabled={off} />
        </Campo>
        <Campo id="nfce-complemento" rotulo="Complemento">
          <Input id="nfce-complemento" value={form.complemento} onChange={(e) => alterar("complemento", e.target.value)} placeholder="Apto, Sala..." disabled={off} />
        </Campo>
      </div>
      <div className="grid grid-cols-[1fr_9rem] gap-3">
        <UfCidadeSelect
          idPrefixo="nfce"
          uf={form.uf}
          codigoCidade={form.codCidade}
          onUfChange={definirUf}
          onCidadeChange={definirCidade}
          nomeCidadePreferido={cidadePreferida}
          disabled={off}
        />
        <Campo id="nfce-cep" rotulo="CEP">
          <Input id="nfce-cep" inputMode="numeric" value={mascararCep(form.cep)} onChange={(e) => alterar("cep", e.target.value)} placeholder="00000-000" disabled={off} />
        </Campo>
      </div>
    </div>
  );
}

function Campo({ id, rotulo, children }: { id: string; rotulo: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
    </div>
  );
}
