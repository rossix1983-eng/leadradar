import {
  LayoutDashboard,
  Radar,
  KanbanSquare,
  Swords,
  Bot,
  Settings,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  description: string;
}

export const navItems: NavItem[] = [
  {
    label: "Tableau de bord",
    href: "/dashboard",
    icon: LayoutDashboard,
    description: "Vue d'ensemble de votre activité commerciale",
  },
  {
    label: "Buyer Discovery",
    href: "/discovery",
    icon: Radar,
    description: "Détectez des acheteurs à forte intention",
  },
  {
    label: "CRM",
    href: "/crm",
    icon: KanbanSquare,
    description: "Pipeline commercial Kanban",
  },
  {
    label: "Concurrence",
    href: "/competitors",
    icon: Swords,
    description: "Intelligence concurrentielle",
  },
  {
    label: "Sales Copilot",
    href: "/copilot",
    icon: Bot,
    description: "Assistant commercial IA",
  },
  {
    label: "Paramètres",
    href: "/settings",
    icon: Settings,
    description: "Entreprise, équipe et intégrations",
  },
];

/** Resolve the active nav item for a given pathname (longest-prefix match). */
export function activeNavItem(pathname: string): NavItem | undefined {
  return navItems
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
}
