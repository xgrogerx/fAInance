"use client";

/**
 * Результаты Python-моделей с сервера: прогноз (Gradient Boosting), риск по категориям
 * (Random Forest), необычные траты (z-оценка) и категории (наивный Байес).
 * Запрос идёт после каждого сохранённого изменения. Если сервис ИИ выключен,
 * сайт показывает упрощённый расчёт из src/lib/ai и пишет об этом.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { DEMO } from "./demo";
import { isoDate } from "./format";
import type { AppState, CategoryId } from "./types";

export interface ServerInsights {
  forecast: { total: number; method: "gradient_boosting" | "pace"; historyMonths: number };
  risks: Partial<Record<CategoryId, { risk: number; method: string }>>;
  anomalies: { id: string; z: number; timesUsual: number }[];
}

export interface ModelInfo {
  forecast: { errorPct: Record<"pace" | "linear" | "gradient_boosting", number>; importances: { feature: string; value: number }[] };
  risk: { accuracy: number; auc: number; ruleAccuracy: number };
}

export interface Guess { category: CategoryId; confidence: number; source: "naive_bayes" | "correction" }

type Status = "loading" | "on" | "off";
interface Ctx {
  status: Status;
  insights: ServerInsights | null;
  info: ModelInfo | null;
  categorize: (texts: string[]) => Promise<Guess[] | null>;
  accuracy: (month: string) => Promise<number | null>;
}
const AiContext = createContext<Ctx | null>(null);

export function AiProvider({ state, today, saving, children }: { state: AppState; today: Date; saving: boolean; children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [insights, setInsights] = useState<ServerInsights | null>(null);
  const [info, setInfo] = useState<ModelInfo | null>(null);
  const request = useRef(0);

  // Пересчёт после того, как изменение сохранилось в базе
  useEffect(() => {
    if (DEMO) { setStatus("off"); return; } // в демо нет Python-сервиса: работают модели из src/lib/ai
    if (saving) return;
    const id = ++request.current;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/ai/insights?today=${isoDate(today)}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as ServerInsights;
        if (id === request.current) { setInsights(data); setStatus("on"); }
      } catch {
        if (id === request.current) { setInsights(null); setStatus("off"); }
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [state.transactions, state.limits, saving, today]);

  useEffect(() => {
    if (status !== "on" || info) return;
    fetch("/api/ai/info").then((r) => (r.ok ? r.json() : null)).then(setInfo, () => {});
  }, [status, info]);

  const categorize = useCallback(async (texts: string[]) => {
    if (DEMO) return null;
    try {
      const res = await fetch("/api/ai/categorize", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texts }) });
      if (!res.ok) return null;
      return ((await res.json()) as { results: Guess[] }).results;
    } catch { return null; }
  }, []);

  const accuracy = useCallback(async (month: string) => {
    if (DEMO) return null;
    try {
      const res = await fetch(`/api/ai/accuracy?month=${month}`);
      if (!res.ok) return null;
      return ((await res.json()) as { accuracy: number | null }).accuracy;
    } catch { return null; }
  }, []);

  return <AiContext.Provider value={{ status, insights, info, categorize, accuracy }}>{children}</AiContext.Provider>;
}

export function useAi() {
  const c = useContext(AiContext);
  if (!c) throw new Error("useAi вне AiProvider");
  return c;
}
