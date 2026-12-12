// API pública do módulo TEF (docs/web-integracao.md, docs/web-tef.md).
export { CartaoTEFDialog, type CartaoTEFDialogProps } from "./components/CartaoTEFDialog";
export { CancelarTEFDialog, type CancelarTEFDialogProps, type TransacaoTEFCancelamento } from "./components/CancelarTEFDialog";
export { TEFAdminDialog, type TEFAdminDialogProps } from "./components/TEFAdminDialog";
export { useAcaoMenuTefAdmin } from "./hooks/use-acao-menu-tef-admin";
export { useRegistrosTefPendentes } from "./hooks/use-registros-tef-pendentes";
