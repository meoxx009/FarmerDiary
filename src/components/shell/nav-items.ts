import {
  BookOpen,
  Calculator,
  CalendarRange,
  CloudSun,
  Compass,
  Home,
  Leaf,
  MessageCircle,
  TrendingUp,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import type { TranslationDictionary } from "@/i18n/types";

export interface NavItemDef {
  id: keyof Pick<
    TranslationDictionary["nav"],
    | "home"
    | "prices"
    | "profit"
    | "diary"
    | "chat"
    | "planner"
    | "advice"
    | "disease"
    | "warehouse"
    | "weather"
  >;
  href: string;
  icon: LucideIcon;
}

export const PRIMARY_NAV_ITEMS: ReadonlyArray<NavItemDef> = [
  { id: "home", href: "/home", icon: Home },
  { id: "prices", href: "/prices", icon: TrendingUp },
  { id: "profit", href: "/profit", icon: Calculator },
  { id: "diary", href: "/diary", icon: BookOpen },
  { id: "chat", href: "/chat", icon: MessageCircle },
];

export const MORE_NAV_ITEMS: ReadonlyArray<NavItemDef> = [
  { id: "planner", href: "/planner", icon: CalendarRange },
  { id: "advice", href: "/advice", icon: Compass },
  { id: "disease", href: "/disease", icon: Leaf },
  { id: "warehouse", href: "/warehouse", icon: Warehouse },
  { id: "weather", href: "/weather", icon: CloudSun },
];
