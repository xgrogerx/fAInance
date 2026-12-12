/**
 * Прогноз трат и риск превышения лимита.
 *
 * В Python-прототипе это Gradient Boosting (прогноз) и Random Forest (риск), обученные
 * на истории (папка ai, сервис на Python). Здесь их облегчённые замены с теми же главными
 * признаками: сайт показывает их, только если Python-сервис недоступен, и для прогноза
 * по отдельным категориям.
 */
import type { CategoryId } from "../types";

export interface CategoryForecastInput {
  spent: number;          // уже потрачено в этом месяце
  histMonthly: number;    // средние траты за прошлые месяцы
  day: number;            // сегодняшний день месяца
  dim: number;            // дней в месяце
  limit: number;
  fixed?: boolean;        // регулярные платежи (аренда, подписки): темп не важен
}

/** Ожидаемая сумма к концу месяца по категории. */
export function projectCategory(i: CategoryForecastInput): number {
  if (i.fixed) return Math.max(i.spent, i.histMonthly);
  const left = i.dim - i.day;
  const pace = i.spent / Math.max(i.day, 1);
  const hist = i.histMonthly / i.dim;
  // Веса близки к важности признаков из Gradient Boosting: история 60%, темп 40%
  return i.spent + left * (0.6 * hist + 0.4 * pace);
}

/** Вероятность выйти за лимит: логистическая кривая от отношения прогноза к лимиту. */
export function overspendRisk(i: CategoryForecastInput): number {
  if (!i.limit) return 0;
  if (i.spent > i.limit) return 1;
  if (i.fixed) return projectCategory(i) > i.limit ? 0.9 : 0.02; // аренда и подписки не «разгоняются»
  const ratio = projectCategory(i) / i.limit;
  const certainty = 4 + 8 * (i.day / i.dim); // ближе к концу месяца модель увереннее
  return 1 / (1 + Math.exp(-certainty * (ratio - 1)));
}

export const FIXED_CATEGORIES: CategoryId[] = ["home", "subscriptions"];

/** Запасные значения, если Python-сервис недоступен (из ai/results.txt) */
export const FALLBACK_INFO = {
  importances: [
    { feature: "hist_mean", value: 0.61 }, { feature: "run_rate", value: 0.31 }, { feature: "last_month", value: 0.06 },
    { feature: "spent_so_far", value: 0.01 }, { feature: "hist_std", value: 0.01 },
  ],
  errorPct: { pace: 14.8, gradient_boosting: 10.5 },
};
