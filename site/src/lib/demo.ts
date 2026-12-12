/**
 * Демо-режим для публикации только фронтенда (например, на Vercel): NEXT_PUBLIC_DEMO=1.
 * Без backend и базы: данные примера лежат в demo-state.json, изменения сохраняются
 * в localStorage браузера, ИИ работает упрощёнными моделями из src/lib/ai.
 */
import type { AppState } from "./types";
import sample from "./demo-state.json";

export const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

const KEY = "fainance_demo_state";
/** Месяц, в котором снят пример данных: даты сдвигаются так, чтобы он стал текущим месяцем */
const SAMPLE_MONTH = { year: 2026, month: 11 }; // декабрь 2026 (месяцы с 0)

function shift(date: string, months: number): string {
  if (!months) return date;
  const [y, m, d] = date.split("-").map(Number);
  const first = new Date(y, m - 1 + months, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const mm = String(first.getMonth() + 1).padStart(2, "0");
  return `${first.getFullYear()}-${mm}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

function sampleState(today: Date): AppState {
  const months = Math.max(0, (today.getFullYear() - SAMPLE_MONTH.year) * 12 + today.getMonth() - SAMPLE_MONTH.month);
  const s = sample as AppState;
  return {
    ...s,
    transactions: s.transactions.map((t) => ({ ...t, date: shift(t.date, months) })),
    goals: s.goals.map((g) => ({ ...g, due: shift(g.due, months) })),
  };
}

export function loadDemo(today: Date): AppState {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return JSON.parse(saved) as AppState;
  } catch { /* повреждённые данные: начнём с примера */ }
  return sampleState(today);
}

export function saveDemo(s: AppState) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* хранилище недоступно: работаем без сохранения */ }
}

export function resetDemo() {
  try { localStorage.removeItem(KEY); } catch { /* ничего */ }
}
