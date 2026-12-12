"use client";

import { useCallback, useState, type ReactElement } from "react";
import { useRegistrarAcaoMenu } from "@/modules/pdv/hooks/acoes-menu";
import { TEFAdminDialog } from "../components/TEFAdminDialog";

/**
 * Registra "Administrativo TEF" no menu lateral e devolve o diálogo para quem monta a tela
 * (a `FrenteDeCaixa`, do WEB-1). Uso:
 *
 *   const tefAdmin = useAcaoMenuTefAdmin();
 *   return <>{...tela...}{tefAdmin}</>;
 *
 * `habilitada` (padrão `true`) permite desligar o item, por exemplo com o caixa fechado.
 * Precisa estar dentro do `AcoesMenuProvider` (já no layout do PDV).
 */
export function useAcaoMenuTefAdmin(habilitada = true): ReactElement {
  const [aberto, setAberto] = useState(false);
  const abrir = useCallback(() => setAberto(true), []);
  useRegistrarAcaoMenu("tef-admin", abrir, habilitada);
  return <TEFAdminDialog open={aberto} onOpenChange={setAberto} />;
}
