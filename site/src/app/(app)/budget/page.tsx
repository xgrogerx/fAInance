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
        <div className="flex gap-[10px]">
          <button type="button" className={`btn ${editLimits ? "lime" : ""}`} onClick={() => setEditLimits((v) => !v)}>{editLimits ? t("common.done") : t("bud.editLimits")}</button>
          <button type="button" className="btn dark" onClick={() => dialog.current?.showModal()}>{t("goal.new")}</button>
        </div>
      </header>

      <section className="card dark flex-row flex-wrap gap-[28px] items-center rounded-[26px]" aria-labelledby="tot-h">
        <div className="donut w-[150px] h-[150px]" role="img" aria-label={t("dash.trackAria", { a: pct(spentPct), b: pct(fcPct) })}
          style={{ background: `conic-gradient(${spentPct > 1 ? "#FF7A59" : "#C6F432"} 0 ${Math.min(spentPct, 1) * 100}%, #5C6B2A ${Math.min(spentPct, 1) * 100}% ${Math.min(fcPct, 1) * 100}%, #34343C ${Math.min(fcPct, 1) * 100}% 100%)` }}>
          <div className="inset-[18px] bg-ink"><span className="num text-[26px]">{pct(spentPct)}</span><span className="small muted">{t("bud.ofBudget")}</span></div>
        </div>
        <div className="grid flex-[1_1_380px] [--min:150px] gap-[18px]">
          <div className="stack gap-[4px]"><h2 id="tot-h" className="small muted font-semibold">{t("bud.spent")}</h2><span className="num text-[22px]">{money(ins.spentTotal)}</span></div>
          <div className="stack gap-[4px]"><span className="small muted font-semibold">{t("bud.budget")}</span><span className="num text-[22px]">{money(ins.budgetTotal)}</span></div>
          <div className="stack gap-[4px]"><span className="small muted font-semibold">{t("bud.forecast")}</span><span className="num text-[22px]" style={{ color: ins.budgetTotal && ins.forecastTotal > ins.budgetTotal ? "#FF9C82" : "var(--lime)" }}>{money(ins.forecastTotal)}</span></div>
          <div className="stack gap-[4px]"><span className="small muted font-semibold">{t("bud.perDay")}</span><span className="num text-[22px]">{money(ins.perDay)}</span></div>
        </div>
      </section>

      <section className="stack" aria-labelledby="cat-h">
        <div className="between items-baseline">
          <h2 id="cat-h" className="h2">{t("bud.categories")}</h2>
          <span className="small muted">{ins.python ? t("bud.riskPython") : t("bud.riskSimple")}</span>
        </div>
        <div className="grid [--min:220px]">
          {ins.categories.map((c) => {
            const p = c.limit ? c.spent / c.limit : 0;
            const chip = riskChip(c.risk, c.limit > 0 && c.spent > c.limit);
            return (
              <article key={c.id} className="card p-[18px] gap-[12px] rounded-[22px]">
                <div className="between"><CategoryTile id={c.id} />{c.limit > 0 && <span className={`chip ${chip.cls}`}>{chip.text}</span>}</div>
                <div className="stack gap-[2px]">
                  <h3 className="h3">{catName(c.id)}</h3>
                  {editLimits ? (
                    <label className="field text-[12px]">{t("bud.limitLabel")}
                      <input className="input min-h-[38px]" inputMode="numeric" defaultValue={c.limit || ""} 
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
              <article className="relative overflow-hidden rounded-[24px] p-[20px] flex flex-col gap-[12px]" key={g.id} style={{ background: s.bg, color: s.fg }}>
                <span className="absolute -right-[40px] -top-[40px] w-[140px] h-[140px] rounded-[50%]" aria-hidden="true" style={{ background: s.blob }} />
                <div className="relative flex justify-between items-baseline gap-[8px]">
                  <h3 className="num text-[17px]">{g.name}</h3>
                  <span className="small font-semibold">{t("bud.until", { date: fullDate(parseDate(g.due)) })}</span>
                </div>
                <div className="relative flex items-baseline gap-[8px]">
                  <span className="num text-[24px]">{money(g.saved)}</span><span>{t("bud.of", { sum: money(g.target) })}</span>
                </div>
                <div className="relative h-[10px] rounded-[999px]" style={{ background: s.track }}>
                  <div className="h-[100%] rounded-[999px]" style={{ width: `${p * 100}%`, background: s.fill }} />
                </div>
                <p className="relative p-[12px] rounded-[14px] text-[14px] leading-[1.45]" style={{ background: s.tip }}>
                  <b>{t("bud.aiTip")}</b> {goalTip(g, ins.monthsLeft(g))}
                </p>
                {topUp === g.id ? (
                  <form className="relative flex gap-[8px]" onSubmit={(e) => {
                    e.preventDefault();
                    const v = numberOf(topUpValue);
                    if (v > 0) dispatch({ type: "topUpGoal", id: g.id, amount: v });
                    setTopUp(null); setTopUpValue("");
                  }}>
                    <input className="input bg-[#fff] text-[#1B1B1F] min-h-[42px]" autoFocus inputMode="numeric" aria-label={t("bud.topUpAria", { name: g.name })} placeholder={t("bud.sumPh")}
                      value={topUpValue} onChange={(e) => setTopUpValue(e.target.value)} />
                    <button type="submit" className="btn sm min-h-[42px]" style={{ background: s.btn, color: s.btnFg }}>{t("common.add")}</button>
                  </form>
                ) : (
                  <div className="relative flex gap-[8px]">
                    <button type="button" className="btn sm min-h-[42px]" style={{ background: s.btn, color: s.btnFg }} onClick={() => setTopUp(g.id)}>{t("bud.topUp")}</button>
                    <button type="button" className="btn sm bg-[transparent] min-h-[42px]" aria-label={t("bud.deleteGoal", { name: g.name })} style={{ color: s.fg }}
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
          <div className="row gap-[12px]">
            <label className="field flex-[1_1_140px]">{t("goal.target")}<input className="input" required inputMode="numeric" value={goal.target} onChange={(e) => setGoal({ ...goal, target: e.target.value })} /></label>
            <label className="field flex-[1_1_140px]">{t("goal.saved")}<input className="input" inputMode="numeric" value={goal.saved} onChange={(e) => setGoal({ ...goal, saved: e.target.value })} placeholder="0" /></label>
          </div>
          <div className="row gap-[12px]">
            <label className="field flex-[1_1_140px]">{t("goal.due")}<input className="input" type="date" required min={isoDate(today)} value={goal.due} onChange={(e) => setGoal({ ...goal, due: e.target.value })} /></label>
            <label className="field flex-[1_1_140px]">{t("goal.monthly")}<input className="input" inputMode="numeric" value={goal.monthly} onChange={(e) => setGoal({ ...goal, monthly: e.target.value })} placeholder="0" /></label>
          </div>
          <p className="ai-hint">{t("goal.hint")}</p>
          <div className="flex gap-[10px] justify-end">
            <button type="button" className="btn soft" onClick={() => dialog.current?.close()}>{t("common.cancel")}</button>
            <button type="submit" className="btn violet">{t("goal.create")}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
