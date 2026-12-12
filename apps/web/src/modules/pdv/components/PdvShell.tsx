"use client";

import type { ReactNode } from "react";
import { SidebarProvider } from "@/shared/ui/primitives/sidebar";
import { ServerStatusAlert } from "@/modules/status/components/ServerStatusAlert";
import { VendaProvider } from "@/modules/venda/hooks/venda-context";
import { AcoesMenuProvider } from "../hooks/acoes-menu";
import { PdvHeader } from "./PdvHeader";
import { PdvSidebar } from "./PdvSidebar";

/**
 * Casca autenticada: menu lateral + cabeçalho + faixa de servidor indisponível + conteúdo.
 * `VendaProvider` fica aqui para o cabeçalho mostrar o nº da venda (como o `Header` legado).
 */
export function PdvShell({ children }: { children: ReactNode }) {
  return (
    <VendaProvider>
    <AcoesMenuProvider>
      <SidebarProvider>
        <div className="flex h-screen max-h-screen w-full min-h-0 overflow-hidden">
          <PdvSidebar />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <PdvHeader />
            <ServerStatusAlert />
            <main className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden">{children}</main>
          </div>
        </div>
      </SidebarProvider>
    </AcoesMenuProvider>
    </VendaProvider>
  );
}
