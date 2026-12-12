/**
 * Экспертная система: правила «ЕСЛИ… ТО…» превращают результаты моделей в советы.
 * Те же правила, что в Python-прототипе (ai/fainance_ai/advisor.py), но тексты на языке интерфейса.
 * ИИ только советует, сам ничего не меняет.
 */
import { catName } from "../categories";
import { money, num, pct } from "../format";
import { t, tn } from "../i18n";
import type { CategoryId, Goal } from "../types";
import type { Anomaly, Subscription } from "./anomalies";

export type Tone = "danger" | "warn" | "good" | "info";

export interface Advice {
  id: string;
  priority: number;
  kind: string;
  tone: Tone;
  risk?: boolean;
  title: string;
  text: string;
  source: string;
  action?: { label: string; href?: string; oneOffTxId?: string };
}

export interface AdviceContext {
  monthKey: string;
  income: number;
  budgetTotal: number;
  spentTotal: number;
  forecastTotal: number;
  daysLeft: number;
  categories: { id: CategoryId; spent: number; limit: number; risk: number }[];
  anomalies: Anomaly[];
  subscriptions: Subscription[];
  goals: Goal[];
  monthsLeft: (g: Goal) => number;
  /** true: прогноз, риск и аномалии посчитал Python-сервис; false: упрощённый расчёт в браузере */
  python: boolean;
}

type Rule = (c: AdviceContext) => Advice[];
const src = (c: AdviceContext, model: "src.rf" | "src.gb" | "src.z") => (c.python ? t(model) : t("src.simple"));

const overspend: Rule = (c) =>
  c.categories.flatMap((cat): Advice[] => {
    const name = catName(cat.id);
    if (cat.limit && cat.spent > cat.limit)
      return [{
        id: `over-${cat.id}-${c.monthKey}`, priority: 95, kind: t("adv.over.kind"), tone: "danger",
        title: t("adv.over.title", { cat: name, sum: money(cat.spent - cat.limit) }),
        text: t("adv.over.text", { spent: money(cat.spent), limit: money(cat.limit) }),
        source: t("src.expert"), action: { label: t("adv.toBudget"), href: "/budget" },
      }];
    if (cat.limit && cat.risk >= 0.6) {
      const perDay = Math.max(cat.limit - cat.spent, 0) / Math.max(c.daysLeft, 1);
      return [{
        id: `risk-${cat.id}-${c.monthKey}`, priority: 90 + Math.round(cat.risk * 5), kind: t("adv.risk.kind", { p: pct(Math.min(cat.risk, 0.99)) }), tone: "warn", risk: true,
        title: t("adv.risk.title", { cat: name }),
        text: t("adv.risk.text", { spent: money(cat.spent), limit: money(cat.limit), count: tn("day", c.daysLeft), perDay: money(perDay) }),
        source: src(c, "src.rf"), action: { label: t("adv.toBudget"), href: "/budget" },
      }];
    }
    return [];
  });

const forecast: Rule = (c) => {
  if (!c.budgetTotal) return []; // без лимитов сравнивать не с чем
  const diff = c.forecastTotal - c.budgetTotal;
  const p = { fc: money(c.forecastTotal), budget: money(c.budgetTotal) };
  return [diff > 0
    ? { id: `fc-${c.monthKey}`, priority: 85, kind: t("adv.fc.kind"), tone: "warn",
        title: t("adv.fc.overTitle", { sum: money(diff) }), text: t("adv.fc.overText", p), source: src(c, "src.gb") }
    : { id: `fc-${c.monthKey}`, priority: 40, kind: t("adv.fc.kind"), tone: "good",
        title: t("adv.fc.okTitle", { sum: money(-diff) }), text: t("adv.fc.okText", p), source: src(c, "src.gb") }];
};

const unusual: Rule = (c) =>
  c.anomalies.slice(0, 2).map((a) => ({
    id: `anom-${a.tx.id}`, priority: 70, kind: t("adv.anom.kind"), tone: "warn" as Tone,
    title: t("adv.anom.title", { sum: money(a.tx.amount, a.tx.currency), desc: a.tx.description }),
    text: t("adv.anom.text", { x: num(Math.round(a.timesUsual)), cat: catName(a.tx.category) }),
    source: src(c, "src.z"), action: { label: t("adv.anom.action"), oneOffTxId: a.tx.id },
  }));

const cafeShare: Rule = (c) => {
  const cafe = c.categories.find((x) => x.id === "cafe");
  if (!cafe || !c.income || cafe.spent / c.income <= 0.15) return [];
  return [{
    id: `cafe-${c.monthKey}`, priority: 60, kind: t("adv.cafe.kind"), tone: "info",
    title: t("adv.cafe.title", { p: pct(cafe.spent / c.income) }),
    text: t("adv.cafe.text", { limit: money(c.income * 0.12), save: money(cafe.spent - c.income * 0.12) }),
    source: t("src.expert"),
  }];
};

const subscriptions: Rule = (c) => {
  if (c.subscriptions.length < 2) return [];
  const total = c.subscriptions.reduce((a, s) => a + s.amount, 0);
  return [{
    id: `subs-${c.monthKey}`, priority: 50, kind: t("adv.subs.kind"), tone: "info",
    title: t("adv.subs.title", { count: tn("payment", c.subscriptions.length), sum: money(total) }),
    text: t("adv.subs.text", { list: c.subscriptions.map((s) => s.merchant).join(", ") }),
    source: t("src.expert"),
  }];
};

const goals: Rule = (c) =>
  c.goals.map((g): Advice => {
    const months = c.monthsLeft(g);
    const need = Math.max(g.target - g.saved, 0) / Math.max(months, 1);
    const kind = t("adv.goal.kind", { name: g.name });
    if (need > g.monthly * 1.05)
      return {
        id: `goal-${g.id}-${c.monthKey}`, priority: 65, kind, tone: "good",
        title: t("adv.goal.moreTitle", { sum: money(need - g.monthly) }),
        text: t("adv.goal.moreText", { monthly: money(g.monthly), need: money(need), left: money(g.target - g.saved), count: tn("month", months) }),
        source: t("src.expert"), action: { label: t("adv.toGoal"), href: "/budget" },
      };
    return {
      id: `goal-${g.id}-${c.monthKey}`, priority: 30, kind, tone: "good",
      title: t("adv.goal.okTitle"), text: t("adv.goal.okText", { saved: money(g.saved), target: money(g.target) }), source: t("src.expert"),
    };
  });

export const RULES: Rule[] = [overspend, forecast, unusual, cafeShare, subscriptions, goals];

export function advise(ctx: AdviceContext): Advice[] {
  return RULES.flatMap((r) => r(ctx)).sort((a, b) => b.priority - a.priority);
}

/** Совет для одной цели, для карточек на странице «Бюджет и цели». */
export function goalTip(g: Goal, months: number): string {
  const left = Math.max(g.target - g.saved, 0);
  if (!left) return t("goalTip.done");
  const need = left / Math.max(months, 1);
  if (need > g.monthly * 1.05) {
    const monthsAtCurrent = Math.ceil(left / Math.max(g.monthly, 1));
    return t("goalTip.more", { need: money(need), monthly: money(g.monthly), count: tn("month", monthsAtCurrent) });
  }
  return t("goalTip.ok", { monthly: money(g.monthly) });
}
