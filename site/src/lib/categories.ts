import { t } from "./i18n";
import type { CategoryId } from "./types";

export interface CategoryInfo {
  id: CategoryId;
  bg: string;
  fg: string;
  chart: string;
}

export const CATEGORIES: Record<CategoryId, CategoryInfo> = {
  groceries:     { id: "groceries",     bg: "#EEE9FF", fg: "#5236E8", chart: "#6D4AFF" },
  cafe:          { id: "cafe",          bg: "#FFE3DA", fg: "#9A3412", chart: "#FF7A59" },
  transport:     { id: "transport",     bg: "#FFF1C2", fg: "#7A4E00", chart: "#E8B100" },
  subscriptions: { id: "subscriptions", bg: "#E4E4E8", fg: "#1B1B1F", chart: "#8A8A94" },
  fun:           { id: "fun",           bg: "#EAF9C8", fg: "#3D5A00", chart: "#A6D61E" },
  tech:          { id: "tech",          bg: "#DDE7FF", fg: "#1E3A8A", chart: "#4B6BD6" },
  home:          { id: "home",          bg: "#F3E8FF", fg: "#6B21A8", chart: "#B07CE8" },
  health:        { id: "health",        bg: "#DCFCE7", fg: "#166534", chart: "#3FA66B" },
  income:        { id: "income",        bg: "#EAF9C8", fg: "#3D5A00", chart: "#C6F432" },
};

/** Название категории на языке интерфейса */
export const catName = (id: CategoryId) => t(`cat.${id}`);
/** Буква на плитке категории */
export const catLetter = (id: CategoryId) => (id === "income" ? "+" : catName(id).charAt(0).toLocaleUpperCase());

export const EXPENSE_CATEGORIES = (Object.keys(CATEGORIES) as CategoryId[]).filter((c) => c !== "income");
