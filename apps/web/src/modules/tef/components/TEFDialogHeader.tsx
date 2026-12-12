"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";

interface TEFDialogHeaderProps {
  icone: LucideIcon;
  titulo: string;
  subtitulo: string;
  antes?: ReactNode;
  children?: ReactNode;
}

/** Cabeçalho comum dos diálogos TEF (ícone, título da solução TEF e subtítulo). */
export function TEFDialogHeader({ icone: Icone, titulo, subtitulo, antes, children }: TEFDialogHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border bg-gradient-to-r from-primary/10 to-transparent px-6 pb-4 pt-6">
      <div className="flex items-center gap-3">
        {antes}
        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/15">
          <Icone className="h-6 w-6 text-primary" />
        </div>
        <div>
          <DialogTitle className="font-heading text-xl">{titulo}</DialogTitle>
          <DialogDescription>{subtitulo}</DialogDescription>
        </div>
      </div>
      {children}
    </div>
  );
}
