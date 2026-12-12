"use client";

import { useState } from "react";
import { LockKeyhole } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { Card } from "@/shared/ui/primitives/card";
import { AbrirCaixaDialog } from "./AbrirCaixaDialog";

/** Cartão "Caixa fechado" com o botão que abre o diálogo de abertura. */
export function CaixaFechado({ onAberto }: { onAberto?: () => void }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <div className="flex w-full flex-1 items-center justify-center p-6">
        <Card className="w-full max-w-md space-y-6 border-border bg-card/70 p-8 text-center backdrop-blur">
          <div className="flex justify-center">
            <div className="rounded-full border border-destructive/30 bg-destructive/10 p-4">
              <LockKeyhole className="h-14 w-14 text-destructive" />
            </div>
          </div>
          <div className="space-y-2">
            <h1 className="font-heading text-2xl font-bold">Caixa fechado</h1>
            <p className="text-muted-foreground">O caixa está fechado. Para vender, é necessário abrir o caixa.</p>
          </div>
          <Button size="lg" className="glow-primary w-full" onClick={() => setAberto(true)}>
            Abrir caixa
          </Button>
        </Card>
      </div>
      <AbrirCaixaDialog open={aberto} onOpenChange={setAberto} onSuccess={onAberto} />
    </>
  );
}
