"use client";

import { useEffect } from "react";
import { Label } from "@/shared/ui/primitives/label";
import { cn } from "@/shared/ui/cn";
import { useCidades, useUfs } from "../hooks/use-localidade";

export interface CidadeEscolhida {
  codigo: string;
  nome: string;
  cep: string;
}

interface UfCidadeSelectProps {
  uf: string;
  codigoCidade: string;
  onUfChange: (uf: string) => void;
  onCidadeChange: (cidade: CidadeEscolhida | null) => void;
  /** Nome da cidade a pré-selecionar quando só o nome é conhecido (loja/cliente). Comparação sem caixa. */
  nomeCidadePreferido?: string;
  disabled?: boolean;
  idPrefixo?: string;
}

export const classeSelectNativo =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

/**
 * UF + cidade (`/cbs/uf`, `/cidade?uf=`), compartilhado pelo Delivery e pela NFC-e (telas.md §3.2).
 * `<select>` nativo: abre e navega pelo teclado sem depender do mouse.
 */
export function UfCidadeSelect({ uf, codigoCidade, onUfChange, onCidadeChange, nomeCidadePreferido, disabled, idPrefixo = "local" }: UfCidadeSelectProps) {
  const ufs = useUfs();
  const cidades = useCidades(uf);

  // Pré-seleciona pelo nome (a loja e o cliente trazem o nome; o select trabalha com o código IBGE).
  useEffect(() => {
    if (codigoCidade || !nomeCidadePreferido || !cidades.data?.length) return;
    const alvo = nomeCidadePreferido.trim().toUpperCase();
    const achada = cidades.data.find((c) => c.str_cidade.trim().toUpperCase() === alvo);
    if (achada) onCidadeChange({ codigo: achada.str_codigocidade, nome: achada.str_cidade, cep: achada.str_cep });
  }, [cidades.data, codigoCidade, nomeCidadePreferido, onCidadeChange]);

  return (
    <div className="grid grid-cols-[6rem_1fr] gap-3">
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefixo}-uf`}>UF</Label>
        <select
          id={`${idPrefixo}-uf`}
          className={classeSelectNativo}
          value={uf}
          disabled={disabled}
          onChange={(e) => {
            onUfChange(e.target.value);
            onCidadeChange(null);
          }}
        >
          <option value="">--</option>
          {(ufs.data ?? []).map((u) => (
            <option key={u.sigla} value={u.sigla}>
              {u.sigla}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefixo}-cidade`}>Cidade</Label>
        <select
          id={`${idPrefixo}-cidade`}
          className={cn(classeSelectNativo)}
          value={codigoCidade}
          disabled={disabled || !uf || cidades.isLoading}
          onChange={(e) => {
            const c = cidades.data?.find((x) => x.str_codigocidade === e.target.value);
            onCidadeChange(c ? { codigo: c.str_codigocidade, nome: c.str_cidade, cep: c.str_cep } : null);
          }}
        >
          <option value="">{cidades.isLoading ? "Carregando..." : "Selecione"}</option>
          {(cidades.data ?? []).map((c) => (
            <option key={c.str_codigocidade} value={c.str_codigocidade}>
              {c.str_cidade}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
