"use client";

/** Собирает все выводы ИИ из состояния: прогноз, риски, необычные траты, подписки, советы. */
import { useMemo } from "react";
import { useAi, type ServerInsights } from "./ai-server";
import { usePrefs } from "./i18n";
import { EXPENSE_CATEGORIES } from "./categories";
import { daysInMonth, isoDate, monthKey, parseDate, toRub } from "./format";
import { useStore } from "./store";
import type { AppState, CategoryId, Goal, Transaction } from "./types";
import { advise, type Advice } from "./ai/advisor";
import { findAnomalies, findSubscriptions, type Anomaly, type Subscription } from "./ai/anomalies";
import { trainCategorizer, type NaiveBayes } from "./ai/categorizer";
import { FIXED_CATEGORIES, overspendRisk, projectCategory } from "./ai/forecast";

export interface CategoryStat {
  id: CategoryId;
  spent: number;
  limit: number;
  histMonthly: number;
  prevMonth: number;
  projected: number;
  risk: number;
}

export interface Insights {
  today: Date;
  monthKey: string;
  day: number;
  dim: number;
  daysLeft: number;
  current: Transaction[];
  spentTotal: number;
  incomeTotal: number;
  prevSpentTotal: number;
  budgetTotal: number;
  forecastTotal: number;
  perDay: number;
  categories: CategoryStat[];
  anomalies: Anomaly[];
  subscriptions: Subscription[];
  upcoming: { date: Date; name: string; amount: number }[];
  advice: Advice[];
  categorizer: NaiveBayes;
  reviewCount: number;
  monthsLeft: (g: Goal) => number;
  balanceRub: number;
  monthNet: number;
  /** true, если прогноз, риски и аномалии посчитаны Python-моделями */
  python: boolean;
  forecastMethod: "gradient_boosting" | "pace" | "browser";
}

const rub = (t: Transaction) => toRub(t.amount, t.currency);

export function computeInsights(state: AppState, today: Date, server: ServerInsights | null = null): Insights {
  const mk = isoDate(today).slice(0, 7);
  const day = today.getDate();
  const dim = daysInMonth(today);
  const prevKeys = [1, 2, 3].map((k) => isoDate(new Date(today.getFullYear(), today.getMonth() - k, 1)).slice(0, 7));

  const expenses = state.transactions.filter((t) => t.type === "expense");
  const current = state.transactions.filter((t) => monthKey(t.date) === mk && t.date <= isoDate(today));
  const history = state.transactions.filter((t) => monthKey(t.date) < mk);

  const sumBy = (list: Transaction[], cat?: CategoryId) =>
    list.filter((t) => t.type === "expense" && (!cat || t.category === cat)).reduce((a, t) => a + rub(t), 0);
  const monthly = (key: string, cat?: CategoryId) => sumBy(expenses.filter((t) => monthKey(t.date) === key), cat);
  const histMean = (cat?: CategoryId) => {
    const vals = prevKeys.map((k) => monthly(k, cat));
    const known = vals.filter((_, i) => expenses.some((t) => monthKey(t.date) === prevKeys[i]));
    return known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0;
  };

  const anomalies: Anomaly[] = server
    ? server.anomalies.flatMap((a) => {
        const tx = state.transactions.find((t) => t.id === a.id);
        return tx && !tx.oneOff ? [{ tx, z: a.z, timesUsual: a.timesUsual }] : [];
      })
    : findAnomalies(history, current);
  const anomalyIds = new Set(anomalies.map((a) => a.tx.id));
  // Разовые и необычные траты не должны раздувать темп в прогнозе
  const regular = current.filter((t) => !t.oneOff && !anomalyIds.has(t.id));
  const oneOffSpent = (cat?: CategoryId) => sumBy(current.filter((t) => t.oneOff || anomalyIds.has(t.id)), cat);

  const categories: CategoryStat[] = EXPENSE_CATEGORIES.map((id) => {
    const spent = sumBy(current, id);
    const limit = state.limits[id] ?? 0;
    const input = { spent: sumBy(regular, id), histMonthly: histMean(id), day, dim, limit, fixed: FIXED_CATEGORIES.includes(id) };
    const projected = projectCategory(input) + oneOffSpent(id);
    const risk = server && limit ? server.risks[id]?.risk ?? 0 : overspendRisk({ ...input, spent, limit });
    return { id, spent, limit, histMonthly: input.histMonthly, prevMonth: monthly(prevKeys[0], id), projected, risk };
  });

  const spentTotal = sumBy(current);
  const forecastTotal = Math.max(spentTotal, server ? server.forecast.total : categories.reduce((a, c) => a + c.projected, 0));
  const budgetTotal = categories.reduce((a, c) => a + c.limit, 0);

  const subscriptions = findSubscriptions(state.transactions.filter((t) => t.date <= isoDate(today)));
  const upcoming = subscriptions
    .map((s) => {
      const thisMonth = new Date(today.getFullYear(), today.getMonth(), s.day);
      const paid = current.some((t) => t.description === s.merchant);
      return { date: paid || s.day < day ? new Date(today.getFullYear(), today.getMonth() + 1, s.day) : thisMonth, name: s.merchant, amount: s.amount };
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const upcomingThisMonth = upcoming.filter((u) => u.date.getMonth() === today.getMonth()).reduce((a, u) => a + u.amount, 0);
  const daysLeft = dim - day;
  const perDay = Math.max(budgetTotal - spentTotal - upcomingThisMonth, 0) / Math.max(daysLeft, 1);

  const monthsLeft = (g: Goal) => {
    const d = parseDate(g.due);
    return Math.max(1, (d.getFullYear() - today.getFullYear()) * 12 + d.getMonth() - today.getMonth());
  };

  const incomeTotal = current.filter((t) => t.type === "income").reduce((a, t) => a + rub(t), 0);
  const incomeTypical = Math.max(incomeTotal, ...prevKeys.map((k) =>
    state.transactions.filter((t) => t.type === "income" && monthKey(t.date) === k).reduce((a, t) => a + rub(t), 0)));

  const subsOnly = subscriptions.filter((s) => {
    const tx = state.transactions.find((t) => t.description === s.merchant);
    return tx?.category === "subscriptions";
  });

  const advice = advise({
    monthKey: mk, income: incomeTypical, budgetTotal, spentTotal, forecastTotal, daysLeft,
    categories: categories.map((c) => ({ id: c.id, spent: c.spent, limit: c.limit, risk: c.risk })),
    anomalies, subscriptions: subsOnly, goals: state.goals, monthsLeft, python: !!server,
  }).filter((a) => !state.hiddenAdvice.includes(a.id));

  const balanceRub = state.accounts.reduce((a, acc) => a + toRub(acc.balance, acc.currency), 0);

  return {
    today, monthKey: mk, day, dim, daysLeft, current, spentTotal, incomeTotal,
    prevSpentTotal: monthly(prevKeys[0]), budgetTotal, forecastTotal, perDay, categories, anomalies,
    subscriptions: subsOnly, upcoming, advice,
    categorizer: trainCategorizer(state.transactions, state.corrections),
    reviewCount: state.transactions.filter((t) => t.needsReview).length,
    monthsLeft, balanceRub, monthNet: incomeTotal - spentTotal,
    python: !!server, forecastMethod: server ? server.forecast.method : "browser",
  };
}

export function useInsights(): Insights {
  const { state, today } = useStore();
  const { insights: server } = useAi();
  const { lang } = usePrefs(); // тексты советов зависят от языка
  return useMemo(() => computeInsights(state, today, server), [state, today, server, lang]); // eslint-disable-line react-hooks/exhaustive-deps
}
