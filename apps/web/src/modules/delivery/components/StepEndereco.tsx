"use client";

import { useCallback, useEffect, useRef, type KeyboardEvent } from "react";
import { MapPinPlus, Pencil, UserPlus } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import type { EnderecoDelivery, StatusEndereco } from "../lib/delivery";
import { NavegacaoPasso } from "./DeliveryStepper";
import { UfCidadeSelect, type CidadeEscolhida } from "./UfCidadeSelect";

interface StepEnderecoProps {
  endereco: EnderecoDelivery;
  status: StatusEndereco;
  onCampo: <K extends keyof EnderecoDelivery>(campo: K, valor: EnderecoDelivery[K]) => void;
  onInserirNovo: () => void;
  onOutroEndereco: () => void;
  onEditar: () => void;
  onVoltar: () => void;
  onAvancar: () => void;
}

const CAMPOS: { campo: "nome" | "endereco" | "numero" | "bairro" | "complemento"; rotulo: string; classe?: string }[] = [
  { campo: "nome", rotulo: "Nome do cliente *", classe: "col-span-6" },
  { campo: "endereco", rotulo: "Endereço *", classe: "col-span-4" },
  { campo: "numero", rotulo: "Número *", classe: "col-span-2" },
  { campo: "bairro", rotulo: "Bairro *", classe: "col-span-3" },
  { campo: "complemento", rotulo: "Complemento", classe: "col-span-3" },
];

const STATUS_TEXTO: Record<StatusEndereco, string> = {
  inserindo: "Novo cadastro",
  selecionado: "Cliente cadastrado",
  editando: "Editando cadastro",
};

/**
 * Passo Endereço. Cliente achado fica só leitura (BROWSE) até "Editar" (EDIT), "Inserir novo"
 * ou "Outro endereço" (INSERT). Enter/↓ vai ao próximo campo; no último, avança.
 */
export function StepEndereco({ endereco, status, onCampo, onInserirNovo, onOutroEndereco, onEditar, onVoltar, onAvancar }: StepEnderecoProps) {
  const editavel = status !== "selecionado";
  const container = useRef<HTMLDivElement>(null);

  const campos = () => Array.from(container.current?.querySelectorAll<HTMLElement>("[data-campo]:not(:disabled), [data-campos-uf] select:not(:disabled)") ?? []);
  useEffect(() => {
    if (editavel) campos()[0]?.focus();
    else container.current?.focus();
  }, [editavel]);

  const navegar = (e: KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const lista = campos();
    const atual = lista.indexOf(e.target as HTMLElement);
    if (atual < 0) {
      if (e.key === "Enter" && e.target === container.current) {
        e.preventDefault();
        onAvancar();
      }
      return;
    }
    // Em <select>, as setas trocam a opção; só o Enter navega.
    if (e.key !== "Enter" && (e.target as HTMLElement).tagName === "SELECT") return;
    e.preventDefault();
    if (e.key === "ArrowUp") lista[Math.max(0, atual - 1)]?.focus();
    else if (atual < lista.length - 1) lista[atual + 1]?.focus();
    else if (e.key === "Enter") onAvancar();
  };

  const onCidade = useCallback(
    (c: CidadeEscolhida | null) => {
      onCampo("codigoCidade", c?.codigo ?? "");
      onCampo("cidade", c?.nome ?? "");
    },
    [onCampo],
  );

  return (
    <div ref={container} tabIndex={-1} className="space-y-4 outline-none" onKeyDown={navegar}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-heading text-lg font-semibold">Endereço de entrega</h3>
          <p className="text-xs text-muted-foreground">
            {STATUS_TEXTO[status]}
            {endereco.codigoCliente ? ` · ${endereco.codigoCliente}` : ""}
          </p>
        </div>
        {endereco.codigoCliente && (
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onInserirNovo}>
              <UserPlus className="h-4 w-4" /> Inserir novo
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onOutroEndereco}>
              <MapPinPlus className="h-4 w-4" /> Outro endereço
            </Button>
            {status === "selecionado" && (
              <Button type="button" variant="outline" size="sm" onClick={onEditar}>
                <Pencil className="h-4 w-4" /> Editar
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-6 gap-3">
        {CAMPOS.map(({ campo, rotulo, classe }) => (
          <div key={campo} className={`space-y-1.5 ${classe ?? ""}`}>
            <Label htmlFor={`delivery-${campo}`}>{rotulo}</Label>
            <Input
              id={`delivery-${campo}`}
              data-campo
              value={endereco[campo]}
              disabled={!editavel}
              onChange={(e) => onCampo(campo, e.target.value)}
              onFocus={(e) => e.target.select()}
            />
          </div>
        ))}
      </div>
      <div data-campos-uf>
        <UfCidadeSelect
          idPrefixo="delivery"
          uf={endereco.uf}
          codigoCidade={endereco.codigoCidade}
          nomeCidadePreferido={endereco.cidade}
          disabled={!editavel}
          onUfChange={(uf) => onCampo("uf", uf)}
          onCidadeChange={onCidade}
        />
      </div>
      <NavegacaoPasso onVoltar={onVoltar} onAvancar={onAvancar} />
    </div>
  );
}
