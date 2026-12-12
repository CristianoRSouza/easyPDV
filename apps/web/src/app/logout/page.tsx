"use client";

import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { useSair } from "@/modules/sessao/hooks/use-sair";

/** Equivale ao `/encerrar` do legado, mas também apaga o cookie de sessão no servidor. */
export default function LogoutPage() {
  const sair = useSair();

  useEffect(() => {
    void sair();
  }, [sair]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="text-center">
        <Loader2 className="mx-auto mb-4 h-8 w-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Encerrando sessão…</p>
      </div>
    </div>
  );
}
