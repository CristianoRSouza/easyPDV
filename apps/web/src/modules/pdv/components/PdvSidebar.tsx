"use client";

import Link from "next/link";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarMenu, SidebarMenuButton,
  SidebarMenuItem, SidebarSeparator, useSidebar,
} from "@/shared/ui/primitives/sidebar";
import { cn } from "@/shared/ui/cn";
import { GRUPOS_MENU, type ItemMenu } from "../nav-items";
import { useAcoesMenu } from "../hooks/acoes-menu";

/** Menu lateral do PDV: grupos do legado no estilo do Manager V2. */
export function PdvSidebar() {
  const { state, isMobile, setOpenMobile } = useSidebar();
  const collapsed = state === "collapsed";
  const { acoes, bloquearSaida } = useAcoesMenu();

  const fecharNoCelular = () => {
    if (isMobile) setOpenMobile(false);
  };

  const renderItem = (item: ItemMenu) => {
    const isLogout = item.url === "/logout";
    if (item.url && !(isLogout && bloquearSaida)) {
      return (
        <SidebarMenuButton asChild tooltip={item.title}>
          <Link
            href={item.url}
            onClick={fecharNoCelular}
            className={cn("transition-colors hover:bg-sidebar-accent/50", isLogout && "text-destructive hover:bg-destructive/20")}
          >
            <item.icon className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{item.title}</span>}
          </Link>
        </SidebarMenuButton>
      );
    }
    const acao = item.acao ? acoes[item.acao] : undefined;
    const habilitado = !!acao?.habilitada;
    const dica = isLogout && bloquearSaida ? "Finalize ou cancele a venda antes de sair" : habilitado || acao ? item.title : `${item.title} (em breve)`;
    return (
      <SidebarMenuButton
        tooltip={dica}
        disabled={!habilitado}
        aria-disabled={!habilitado}
        onClick={() => {
          if (!habilitado) return;
          fecharNoCelular();
          acao?.executar();
        }}
        className={cn("transition-colors", habilitado ? "cursor-pointer hover:bg-sidebar-accent/50" : "cursor-not-allowed opacity-50")}
      >
        <item.icon className="h-4 w-4 shrink-0" />
        {!collapsed && <span>{item.title}</span>}
      </SidebarMenuButton>
    );
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarContent>
        <div className={cn("px-4 py-5", collapsed && "px-2")}>
          {collapsed ? (
            <div className="text-center font-heading text-lg font-bold text-primary">E</div>
          ) : (
            <div>
              <h1 className="font-heading text-lg font-bold tracking-tight text-sidebar-foreground">
                <span className="text-primary">Easy</span>PDV
              </h1>
              <p className="mt-0.5 text-xs text-sidebar-foreground/50">Frente de caixa</p>
            </div>
          )}
        </div>
        {GRUPOS_MENU.map((grupo, i) => (
          <div key={grupo.label}>
            {i > 0 && <SidebarSeparator />}
            <SidebarGroup>
              {!collapsed && <SidebarGroupLabel>{grupo.label}</SidebarGroupLabel>}
              <SidebarGroupContent>
                <SidebarMenu>
                  {grupo.items.map((item) => (
                    <SidebarMenuItem key={item.title}>{renderItem(item)}</SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </div>
        ))}
      </SidebarContent>
    </Sidebar>
  );
}
