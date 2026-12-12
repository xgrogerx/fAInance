"use client";

import { useEffect, useRef, useState } from "react";
import { CategoryTile } from "@/components/CategoryTile";
import { Icon } from "@/components/Icon";
import { goalTip } from "@/lib/ai/advisor";
import { catName } from "@/lib/categories";
import { fullDate, isoDate, money, monthName, parseDate, pct } from "@/lib/format";
import { t, tn, usePrefs } from "@/lib/i18n";
import { useInsights } from "@/lib/insights";
import { newId, useStore } from "@/lib/store";

const GOAL_STYLES = [
  { bg: "#6D4AFF", fg: "#fff", blob: "#8466FF", track: "#5235D6", fill: "#C6F432", tip: "#5A3AE6", btn: "#fff", btnFg: "#1B1B1F" },
  { bg: "#C6F432", fg: "#1B1B1F", blob: "#D7FA6B", track: "#AED62A", fill: "#1B1B1F", tip: "#D7FA6B", btn: "#1B1B1F", btnFg: "#fff" },
  { bg: "var(--surface)", fg: "var(--text)", blob: "var(--coral-soft)", track: "var(--track)", fill: "#FF7A59", tip: "var(--surface-2)", btn: "var(--contrast)", btnFg: "var(--on-contrast)" },
];

function riskChip(r: number, over: boolean) {
  if (over) return { cls: "coral", text: t("bud.over") };
  if (r >= 0.7) return { cls: "coral", text: t("bud.risk", { p: pct(Math.min(r, 0.99)) }) };
  if (r >= 0.4) return { cls: "amber", text: t("bud.risk", { p: pct(r) }) };
  return { cls: "lime", text: t("bud.risk", { p: pct(r) }) };
}

export default function Budget() {
  usePrefs();
  const { state, dispatch, today } = useStore();
  const ins = useInsights();
  const [editLimits, setEditLimits] = useState(false);
  const [topUp, setTopUp] = useState<string | null>(null);
  const [topUpValue, setTopUpValue] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const [goal, setGoal] = useState({ name: "", target: "", saved: "", due: "", monthly: "" });

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("new")) dialog.current?.showModal();
  }, []);

  const spentPct = ins.budgetTotal ? ins.spentTotal / ins.budgetTotal : 0;
  const fcPct = ins.budgetTotal ? ins.forecastTotal / ins.budgetTotal : 0;
  const numberOf = (s: string) => Number(s.replace(/\s/g, "").replace(",", ".") || 0);

  function addGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!(numberOf(goal.target) > 0)) return;
    dispatch({ type: "addGoal", goal: {
      id: newId(), name: goal.name.trim(), target: numberOf(goal.target), saved: numberOf(goal.saved),
      due: goal.due, monthly: numberOf(goal.monthly),
    }});
    setGoal({ name: "", target: "", saved: "", due: "", monthly: "" });
    dialog.current?.close();
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="h1">{t("nav.budget")}</h1>
          <span className="muted">{t("bud.subtitle", { month: monthName(today), year: today.getFullYear(), count: tn("day", ins.daysLeft) })}</span>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button type="button" className={`btn ${editLimits ? "lime" : ""}`} onClick={() => setEditLimits((v) => !v)}>{editLimits ? t("common.done") : t("bud.editLimits")}</button>
          <button type="button" className="btn dark" onClick={() => dialog.current?.showModal()}>{t("goal.new")}</button>
        </div>
      </header>

      <section className="card dark" aria-labelledby="tot-h" style={{ flexDirection: "row", flexWrap: "wrap", gap: 28, alignItems: "center", borderRadius: 26 }}>
        <div className="donut" role="img" aria-label={t("dash.trackAria", { a: pct(spentPct), b: pct(fcPct) })}
          style={{ width: 150, height: 150, background: `conic-gradient(${spentPct > 1 ? "#FF7A59" : "#C6F432"} 0 ${Math.min(spentPct, 1) * 100}%, #5C6B2A ${Math.min(spentPct, 1) * 100}% ${Math.min(fcPct, 1) * 100}%, #34343C ${Math.min(fcPct, 1) * 100}% 100%)` }}>
          <div style={{ inset: 18, background: "var(--ink)" }}><span className="num" style={{ fontSize: 26 }}>{pct(spentPct)}</span><span className="small muted">{t("bud.ofBudget")}</span></div>
        </div>
        <div className="grid" style={{ flex: "1 1 380px", ["--min" as string]: "150px", gap: 18 }}>
          <div className="stack" style={{ gap: 4 }}><h2 id="tot-h" className="small muted" style={{ fontWeight: 600 }}>{t("bud.spent")}</h2><span className="num" style={{ fontSize: 22 }}>{money(ins.spentTotal)}</span></div>
          <div className="stack" style={{ gap: 4 }}><span className="small muted" style={{ fontWeight: 600 }}>{t("bud.budget")}</span><span className="num" style={{ fontSize: 22 }}>{money(ins.budgetTotal)}</span></div>
          <div className="stack" style={{ gap: 4 }}><span className="small muted" style={{ fontWeight: 600 }}>{t("bud.forecast")}</span><span className="num" style={{ fontSize: 22, color: ins.budgetTotal && ins.forecastTotal > ins.budgetTotal ? "#FF9C82" : "var(--lime)" }}>{money(ins.forecastTotal)}</span></div>
          <div className="stack" style={{ gap: 4 }}><span className="small muted" style={{ fontWeight: 600 }}>{t("bud.perDay")}</span><span className="num" style={{ fontSize: 22 }}>{money(ins.perDay)}</span></div>
        </div>
      </section>

      <section className="stack" aria-labelledby="cat-h">
        <div className="between" style={{ alignItems: "baseline" }}>
          <h2 id="cat-h" className="h2">{t("bud.categories")}</h2>
          <span className="small muted">{ins.python ? t("bud.riskPython") : t("bud.riskSimple")}</span>
        </div>
        <div className="grid" style={{ ["--min" as string]: "220px" }}>
          {ins.categories.map((c) => {
            const p = c.limit ? c.spent / c.limit : 0;
            const chip = riskChip(c.risk, c.limit > 0 && c.spent > c.limit);
            return (
              <article key={c.id} className="card" style={{ padding: 18, gap: 12, borderRadius: 22 }}>
                <div className="between"><CategoryTile id={c.id} />{c.limit > 0 && <span className={`chip ${chip.cls}`}>{chip.text}</span>}</div>
                <div className="stack" style={{ gap: 2 }}>
                  <h3 className="h3">{catName(c.id)}</h3>
                  {editLimits ? (
                    <label className="field" style={{ fontSize: 12 }}>{t("bud.limitLabel")}
                      <input className="input" inputMode="numeric" defaultValue={c.limit || ""} style={{ minHeight: 38 }}
                        onBlur={(e) => { const v = numberOf(e.target.value); if (v !== c.limit && v >= 0) dispatch({ type: "setLimit", category: c.id, value: v }); }} />
                    </label>
                  ) : (
                    <span className="small muted">{c.limit ? t("bud.spentOf", { a: money(c.spent), b: money(c.limit) }) : t("bud.noLimit", { a: money(c.spent) })}</span>
                  )}
                </div>
                <div className="track"><span style={{ width: `${Math.min(p, 1) * 100}%`, background: p >= 0.85 ? "var(--coral)" : "var(--violet)" }} /></div>
                <span className="small muted">{t("bud.projected", { sum: money(c.projected) })}</span>
              </article>
            );
          })}
        </div>
      </section>

      <section className="stack" aria-labelledby="goal-h">
        <h2 id="goal-h" className="h2">{t("bud.goals")}</h2>
        {!state.goals.length && <p className="muted">{t("bud.noGoals")}</p>}
        <div className="grid">
          {state.goals.map((g, i) => {
            const s = GOAL_STYLES[i % GOAL_STYLES.length];
            const p = Math.min(g.saved / g.target, 1);
            return (
              <article key={g.id} style={{ position: "relative", overflow: "hidden", background: s.bg, color: s.fg, borderRadius: 24, padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
                <span aria-hidden="true" style={{ position: "absolute", right: -40, top: -40, width: 140, height: 140, borderRadius: "50%", background: s.blob }} />
                <div style={{ position: "relative", display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                  <h3 className="num" style={{ fontSize: 17 }}>{g.name}</h3>
                  <span className="small" style={{ fontWeight: 600 }}>{t("bud.until", { date: fullDate(parseDate(g.due)) })}</span>
                </div>
                <div style={{ position: "relative", display: "flex", alignItems: "baseline", gap: 8 }}>
                  <span className="num" style={{ fontSize: 24 }}>{money(g.saved)}</span><span>{t("bud.of", { sum: money(g.target) })}</span>
                </div>
                <div style={{ position: "relative", height: 10, borderRadius: 999, background: s.track }}>
                  <div style={{ width: `${p * 100}%`, height: "100%", borderRadius: 999, background: s.fill }} />
                </div>
                <p style={{ position: "relative", padding: 12, borderRadius: 14, background: s.tip, fontSize: 14, lineHeight: 1.45 }}>
                  <b>{t("bud.aiTip")}</b> {goalTip(g, ins.monthsLeft(g))}
                </p>
                {topUp === g.id ? (
                  <form style={{ position: "relative", display: "flex", gap: 8 }} onSubmit={(e) => {
                    e.preventDefault();
                    const v = numberOf(topUpValue);
                    if (v > 0) dispatch({ type: "topUpGoal", id: g.id, amount: v });
                    setTopUp(null); setTopUpValue("");
                  }}>
                    <input className="input" autoFocus inputMode="numeric" aria-label={t("bud.topUpAria", { name: g.name })} placeholder={t("bud.sumPh")}
                      value={topUpValue} onChange={(e) => setTopUpValue(e.target.value)} style={{ background: "#fff", color: "#1B1B1F", minHeight: 42 }} />
                    <button type="submit" className="btn sm" style={{ background: s.btn, color: s.btnFg, minHeight: 42 }}>{t("common.add")}</button>
                  </form>
                ) : (
                  <div style={{ position: "relative", display: "flex", gap: 8 }}>
                    <button type="button" className="btn sm" style={{ background: s.btn, color: s.btnFg, minHeight: 42 }} onClick={() => setTopUp(g.id)}>{t("bud.topUp")}</button>
                    <button type="button" className="btn sm" aria-label={t("bud.deleteGoal", { name: g.name })} style={{ background: "transparent", color: s.fg, minHeight: 42 }}
                      onClick={() => dispatch({ type: "deleteGoal", id: g.id })}><Icon name="trash" size={16} /></button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <dialog ref={dialog} className="modal" aria-labelledby="ng-h">
        <form className="modal-body" onSubmit={addGoal}>
          <div className="between">
            <h2 id="ng-h" className="h2">{t("goal.new")}</h2>
            <button type="button" className="btn soft icon-btn" aria-label={t("common.close")} onClick={() => dialog.current?.close()}><Icon name="close" /></button>
          </div>
          <label className="field">{t("goal.name")}<input className="input" required maxLength={80} value={goal.name} onChange={(e) => setGoal({ ...goal, name: e.target.value })} placeholder={t("goal.namePh")} /></label>
          <div className="row" style={{ gap: 12 }}>
            <label className="field" style={{ flex: "1 1 140px" }}>{t("goal.target")}<input className="input" required inputMode="numeric" value={goal.target} onChange={(e) => setGoal({ ...goal, target: e.target.value })} /></label>
            <label className="field" style={{ flex: "1 1 140px" }}>{t("goal.saved")}<input className="input" inputMode="numeric" value={goal.saved} onChange={(e) => setGoal({ ...goal, saved: e.target.value })} placeholder="0" /></label>
          </div>
          <div className="row" style={{ gap: 12 }}>
            <label className="field" style={{ flex: "1 1 140px" }}>{t("goal.due")}<input className="input" type="date" required min={isoDate(today)} value={goal.due} onChange={(e) => setGoal({ ...goal, due: e.target.value })} /></label>
            <label className="field" style={{ flex: "1 1 140px" }}>{t("goal.monthly")}<input className="input" inputMode="numeric" value={goal.monthly} onChange={(e) => setGoal({ ...goal, monthly: e.target.value })} placeholder="0" /></label>
          </div>
          <p className="ai-hint">{t("goal.hint")}</p>
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
            <button type="button" className="btn soft" onClick={() => dialog.current?.close()}>{t("common.cancel")}</button>
            <button type="submit" className="btn violet">{t("goal.create")}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
