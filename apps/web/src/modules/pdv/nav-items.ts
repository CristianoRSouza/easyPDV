import {
  ClipboardList, CreditCard, FileText, Headphones, Home, Package, Power, Settings, ShoppingCart, Tag, TrendingDown,
  TrendingUp, Truck, UserPlus, XCircle,
  type LucideIcon,
} from "lucide-react";

/** Ações que a tela de venda registra no menu (ver `AcoesMenuProvider`). */
export type AcaoMenu = "nova-venda" | "cancelar-venda" | "tef-admin";

export interface ItemMenu {
  title: string;
  icon: LucideIcon;
  /** Rota da página (só "Logout" tem hoje). */
  url?: string;
  /** Ação executada pela tela montada (venda, TEF). Sem quem a registre, fica desabilitada. */
  acao?: AcaoMenu;
}

export interface GrupoMenu {
  label: string;
  items: ItemMenu[];
}

/**
 * Mesmos grupos e itens do `AppSidebar.tsx` legado. Lá a maioria apontava para rotas SPA que não
 * existiam; aqui esses itens aparecem desabilitados ("em breve") até a tela existir.
 */
export const GRUPOS_MENU: GrupoMenu[] = [
  {
    label: "Caixa",
    items: [
      { title: "Suprimento", icon: TrendingUp },
      { title: "Sangria", icon: TrendingDown },
      { title: "Fechamento de caixa", icon: Package },
    ],
  },
  {
    label: "Vendas",
    items: [
      { title: "Nova venda", icon: Home, acao: "nova-venda" },
      { title: "Cancelar venda", icon: XCircle, acao: "cancelar-venda" },
      { title: "Tabela de preços", icon: Tag },
      { title: "Lançar vendedor", icon: UserPlus },
      { title: "Consultar vendas", icon: ShoppingCart },
      { title: "Comandas", icon: ClipboardList },
      { title: "Controle de delivery", icon: Truck },
    ],
  },
  { label: "TEF", items: [{ title: "Administrativo TEF", icon: CreditCard, acao: "tef-admin" }] },
  { label: "Fiscal", items: [{ title: "NFe / NFC-e emitidas", icon: FileText }] },
  {
    label: "Sistema",
    items: [
      { title: "Configurações", icon: Settings },
      { title: "Solicitar suporte", icon: Headphones },
      { title: "Abrir gaveta", icon: Package },
      { title: "Logout", icon: Power, url: "/logout" },
    ],
  },
];
