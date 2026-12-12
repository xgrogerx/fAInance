"use client";

/**
 * Состояние приложения в браузере. Данные приходят из PostgreSQL через /api/state.
 * Каждое действие сразу меняет экран (тот же reducer, что и раньше) и отправляется
 * на сервер (/api/actions), который сохраняет его в базе. Действия уходят по очереди.
 */
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Action } from "./actions";
import { AiProvider } from "./ai-server";
import { DEMO, loadDemo, saveDemo } from "./demo";
import { t } from "./i18n";
import { reduce } from "./reducer";
import type { AppState } from "./types";

export { newId } from "./actions";

interface Ctx { state: AppState; dispatch: (a: Action) => void; today: Date; saving: boolean }
const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<AppState | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  const today = useMemo(() => new Date(), []);

  const load = useCallback(async () => {
    if (DEMO) { setState(loadDemo(today)); return; }
    const res = await fetch("/api/state", { cache: "no-store" });
    if (res.status === 401) { router.replace("/login"); return; }
    if (!res.ok) throw new Error(t("store.loadError"));
    setState(await res.json());
  }, [router, today]);

  useEffect(() => { load().catch(() => setError(t("store.loadError"))); }, [load]);

  const dispatch = useCallback((a: Action) => {
    if (DEMO) {
      setState((s) => { if (!s) return s; const next = reduce(s, a); saveDemo(next); return next; });
      return;
    }
    setState((s) => (s ? reduce(s, a) : s));
    pending.current++; setSaving(true);
    queue.current = queue.current.then(async () => {
      try {
        const res = await fetch("/api/actions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(a) });
        if (res.status === 401) { router.replace("/login"); return; }
        if (!res.ok) throw new Error(String(res.status));
      } catch {
        setError(t("store.saveError"));
        await load().catch(() => {});
      } finally {
        if (--pending.current === 0) setSaving(false);
      }
    });
  }, [load, router]);

  useEffect(() => { if (!error || !state) return; const t = setTimeout(() => setError(""), 5000); return () => clearTimeout(t); }, [error, state]);

  if (!state) return <div className="boot" aria-busy={!error}>{error || t("store.loading")}</div>;
  return (
    <StoreContext.Provider value={{ state, dispatch, today, saving }}>
      <AiProvider state={state} today={today} saving={saving}>
        {children}
      </AiProvider>
      {error && <div className="toast bg-[#9A3412]" role="alert">{error}</div>}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const c = useContext(StoreContext);
  if (!c) throw new Error("useStore вне StoreProvider");
  return c;
}
