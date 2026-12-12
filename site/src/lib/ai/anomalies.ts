/**
 * Необычные траты: z-оценка по логарифму суммы, с медианой и MAD вместо среднего и
 * стандартного отклонения (устойчиво к прошлым крупным покупкам). Как в Python-прототипе.
 */
import type { CategoryId, Transaction } from "../types";
import { toRub } from "../format";

export interface Anomaly {
  tx: Transaction;
  z: number;
  timesUsual: number;
}

const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function findAnomalies(history: Transaction[], recent: Transaction[], threshold = 2.5, minHistory = 5): Anomaly[] {
  const byCat = new Map<CategoryId, number[]>();
  for (const t of history) {
    if (t.type !== "expense") continue;
    const a = byCat.get(t.category) ?? [];
    a.push(Math.log1p(toRub(t.amount, t.currency)));
    byCat.set(t.category, a);
  }
  const out: Anomaly[] = [];
  for (const t of recent) {
    const logs = byCat.get(t.category);
    if (t.type !== "expense" || t.oneOff || !logs || logs.length < minHistory) continue;
    const med = median(logs);
    const mad = 1.4826 * median(logs.map((x) => Math.abs(x - med)));
    if (mad <= 0) continue;
    const value = Math.log1p(toRub(t.amount, t.currency));
    const z = (value - med) / mad;
    if (z > threshold) out.push({ tx: t, z, timesUsual: toRub(t.amount, t.currency) / Math.expm1(med) });
  }
  return out.sort((a, b) => b.z - a.z);
}

export interface Subscription {
  merchant: string;
  amount: number;
  months: number;
  day: number;
}

/** Регулярные платежи: одно и то же описание раз в месяц примерно на одну сумму. */
export function findSubscriptions(history: Transaction[], minMonths = 3): Subscription[] {
  const groups = new Map<string, Transaction[]>();
  for (const t of history) {
    if (t.type !== "expense") continue;
    const a = groups.get(t.description) ?? [];
    a.push(t);
    groups.set(t.description, a);
  }
  const subs: Subscription[] = [];
  for (const [merchant, list] of groups) {
    const months = new Set(list.map((t) => t.date.slice(0, 7))).size;
    if (months < minMonths || list.length > months * 1.2) continue;
    const amounts = list.map((t) => toRub(t.amount, t.currency));
    const mean = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    const sd = Math.sqrt(amounts.reduce((a, b) => a + (b - mean) ** 2, 0) / amounts.length);
    if (sd / mean >= 0.1) continue;
    subs.push({ merchant, amount: median(amounts), months, day: median(list.map((t) => Number(t.date.slice(8)))) });
  }
  return subs.sort((a, b) => a.day - b.day);
}
