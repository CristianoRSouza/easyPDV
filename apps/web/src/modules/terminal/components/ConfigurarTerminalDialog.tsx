"use client";

import { useEffect, useState, type FormEvent } from "react";
import { MonitorCog } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/primitives/dialog";
import { TecladoNumerico } from "@/shared/ui/TecladoNumerico";
import { parseTerminal } from "../api/terminal-cookie";

interface ConfigurarTerminalDialogProps {
  open: boolean;
  /** Valor atual (pré-preenche o campo). */
  atual: number | null;
  /** Sem terminal configurado o diálogo não pode ser fechado sem salvar. */
  obrigatorio?: boolean;
  onOpenChange: (open: boolean) => void;
  onSalvar: (codigo: number) => void;
}

/**
 * Configuração da máquina: qual terminal (TBL_CADASTROTERMINAL) este navegador opera. No Delphi
 * isso era configuração do servidor; na V2 vai no login (decisões.md item 10).
 */
export function ConfigurarTerminalDialog({ open, atual, obrigatorio = false, onOpenChange, onSalvar }: ConfigurarTerminalDialogProps) {
  const [valor, setValor] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicia o formulário a cada abertura
      setValor(atual ? String(atual) : "");
      setErro(null);
    }
  }, [open, atual]);

  const salvar = (event?: FormEvent) => {
    event?.preventDefault();
    const codigo = parseTerminal(valor);
    if (!codigo) {
      setErro("Informe um código de terminal válido (número maior que zero).");
      return;
    }
    onSalvar(codigo);
    onOpenChange(false);
  };

  const fechar = (next: boolean) => {
    if (!next && obrigatorio) return;
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={fechar}>
      <DialogContent className="max-w-sm" onEscapeKeyDown={(e) => obrigatorio && e.preventDefault()} onPointerDownOutside={(e) => obrigatorio && e.preventDefault()}>
        <DialogHeader>
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/15">
            <MonitorCog className="h-6 w-6 text-primary" />
          </div>
          <DialogTitle className="font-heading">Terminal desta máquina</DialogTitle>
          <DialogDescription>
            {obrigatorio
              ? "Primeiro uso neste navegador: informe o código do terminal de caixa."
              : "O código do terminal fica salvo neste navegador e vai em todo login."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={salvar} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="codigo-terminal">Código do terminal</Label>
            <Input
              id="codigo-terminal"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              value={valor}
              onChange={(e) => {
                setValor(e.target.value.replace(/\D/g, ""));
                setErro(null);
              }}
              className="h-12 text-center font-heading text-2xl font-bold bg-card/60"
              aria-invalid={!!erro}
            />
            {erro && <p className="text-sm text-destructive">{erro}</p>}
          </div>
          <TecladoNumerico
            onTecla={(t) => setValor((v) => (v + t).slice(0, 9))}
            onApagar={() => setValor((v) => v.slice(0, -1))}
            onLimpar={() => setValor("")}
          />
          <DialogFooter className="gap-2 sm:gap-2">
            {!obrigatorio && (
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
            )}
            <Button type="submit" className="glow-primary">
              Salvar terminal
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
