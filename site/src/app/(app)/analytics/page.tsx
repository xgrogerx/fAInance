"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CategoryTile } from "@/components/CategoryTile";
import { FALLBACK_INFO } from "@/lib/ai/forecast";
import { useAi } from "@/lib/ai-server";
import { catName } from "@/lib/categories";
import type { Key } from "@/lib/dict";
import { dayMonth, isoDate, money, monthKey, monthLower, monthName, monthShort, num, parseDate, pct, toRub, weekdaysShort } from "@/lib/format";
import { t, tn, usePrefs } from "@/lib/i18n";
import { useInsights } from "@/lib/insights";
import { useStore } from "@/lib/store";

type Period = "month" | "quarter";

export default function Analytics() {
  usePrefs();
  const { state, today } = useStore();
  const ins = useInsights();
  const { info } = useAi();
  const [period, setPeriod] = useState<Period>("month");
  const dim = ins.dim;

  const daily = useMemo(() => {
    const d = new Array(dim + 1).fill(0);
    for (const tx of ins.current) if (tx.type === "expense") d[Number(tx.date.slice(8))] += toRub(tx.amount, tx.currency);
    return d;
  }, [ins.current, dim]);

  // Недели месяца: факт и прогноз на оставшиеся дни
  const perDayForecast = ins.daysLeft ? (ins.forecastTotal - ins.spentTotal) / ins.daysLeft : 0;
  const weeks = [0, 1, 2, 3, 4].map((w) => {
    const from = w * 7 + 1, to = Math.min(from + 6, dim);
    let a = 0, f = 0;
    for (let d = from; d <= to; d++) { if (d <= ins.day) a += daily[d]; else f += perDayForecast; }
    return { name: `${from}–${to}`, a, f, days: to - from + 1 };
  }).filter((w) => w.days > 0);

  const months = useMemo(() => [3, 2, 1, 0].map((k) => {
    const d = new Date(today.getFullYear(), today.getMonth() - k, 1);
    const key = isoDate(d).slice(0, 7);
    const a = state.transactions.filter((tx) => tx.type === "expense" && monthKey(tx.date) === key).reduce((s, tx) => s + toRub(tx.amount, tx.currency), 0);
    return { name: monthShort(d), a: k === 0 ? ins.spentTotal : a, f: k === 0 ? ins.forecastTotal - ins.spentTotal : 0 };
  }), [state.transactions, today, ins.spentTotal, ins.forecastTotal]);

  const bars = period === "month" ? weeks : months;
  const budgetLine = period === "month" ? ins.budgetTotal / (dim / 7) : ins.budgetTotal;
  const max = Math.max(...bars.map((b) => b.a + b.f), budgetLine, 1) * 1.1;

  // Календарь трат
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const maxDay = Math.max(...daily.slice(1, ins.day + 1), 0);
  const level = (v: number) => {
    const r = v / (maxDay || 1);
    if (r >= 0.5) return { bg: "#6D4AFF", fg: "#fff" };
    if (r >= 0.15) return { bg: "#B9A6FF", fg: "#1B1B1F" };
    if (v > 0) return { bg: "#E3DBFF", fg: "#1B1B1F" };
    return { bg: "var(--track)", fg: "var(--muted)" };
  };
  const topDays = daily.map((v, d) => ({ v, d })).slice(1, ins.day + 1).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 3).map((x) => x.d).sort((a, b) => a - b);

  // Сравнение с прошлым месяцем на ту же дату
  const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const prevKey = isoDate(prev).slice(0, 7);
  const sameDayPrev = (cat: string) => state.transactions.filter((tx) => tx.type === "expense" && tx.category === cat && monthKey(tx.date) === prevKey && Number(tx.date.slice(8)) <= ins.day)
    .reduce((s, tx) => s + toRub(tx.amount, tx.currency), 0);
  const compare = ins.categories.filter((c) => c.spent > 0 && c.id !== "home").map((c) => {
    const before = sameDayPrev(c.id);
    return { ...c, delta: before ? c.spent / before - 1 : null };
  }).sort((a, b) => b.spent - a.spent).slice(0, 5);

  // Отчёт за прошлый месяц
  const prevStats = ins.categories.map((c) => ({ ...c, growth: c.histMonthly ? c.prevMonth / c.histMonthly - 1 : 0 }));
  const growth = [...prevStats].filter((c) => c.prevMonth > 1000).sort((a, b) => b.growth - a.growth)[0];
  const subsTotal = ins.subscriptions.reduce((a, s) => a + s.amount, 0);

  // Важность признаков и ошибка: из обученной модели на сервере или запасные значения
  const importances = info?.forecast.importances ?? FALLBACK_INFO.importances;
  const errorPct = info?.forecast.errorPct ?? FALLBACK_INFO.errorPct;
  const methodKey = (ins.forecastMethod === "browser" ? "an.method.off" : `an.method.${ins.forecastMethod}`) as Key;

  return (
    <>
      <header className="page-head">
        <div><h1 className="h1">{t("nav.analytics")}</h1><span className="muted">{monthName(today)} {today.getFullYear()}</span></div>
        <div className="segmented" role="group" aria-label={t("an.period")}>
          <button type="button" aria-pressed={period === "month"} onClick={() => setPeriod("month")}>{t("an.month")}</button>
          <button type="button" aria-pressed={period === "quarter"} onClick={() => setPeriod("quarter")}>{t("an.quarter")}</button>
        </div>
      </header>

      <div className="row">
        <section className="card grow-2" aria-labelledby="fc-h">
          <div className="between items-start">
            <div className="stack gap-[4px]">
              <h2 id="fc-h" className="h3">{t("an.forecast")}</h2>
              <span className="small muted">{period === "month" ? t("an.byWeeks") : t("an.byMonths")}</span>
            </div>
            <div className="small flex flex-wrap gap-[14px]">
              <span className="flex items-center gap-[6px]"><span className="dot bg-[#6D4AFF]" />{t("an.fact")}</span>
              <span className="flex items-center gap-[6px]"><span className="dot bg-[#D9CFFF]" />{t("an.fc")}</span>
              <span className="flex items-center gap-[6px]"><span className="w-[14px]" style={{ borderTop: "2px dashed #FF7A59" }} />{period === "month" ? t("an.weekBudget") : t("an.monthBudget")}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-[26px] items-baseline">
            <div className="stack gap-0"><span className="num text-[30px] text-violet-ink">{money(ins.forecastTotal)}</span><span className="small muted">{t("an.expectedBy", { date: dayMonth(new Date(today.getFullYear(), today.getMonth(), dim)) })}</span></div>
            <div className="stack gap-0"><span className="num text-[20px]">{money(ins.spentTotal)}</span><span className="small muted">{t("an.alreadySpent")}</span></div>
          </div>
          <div role="img" aria-label={bars.map((b) => `${b.name}: ${money(b.a + b.f)}`).join(", ")} className="bars">
            {ins.budgetTotal > 0 && <div className="absolute right-0" aria-hidden="true" style={{ left: 0, bottom: `${(budgetLine / max) * 100}%`, borderTop: "2px dashed #FF7A59" }} />}
            {bars.map((b) => (
              <div className="flex-[1_1_0] h-[100%] flex flex-col justify-end" key={b.name}>
                <span className="bar-label">{t("an.thousand", { n: num((b.a + b.f) / 1000, 1) })}</span>
                {b.f > 0 && <div className="bg-[#D9CFFF]" style={{ height: `${(b.f / max) * 100}%`, borderRadius: b.a > 0 ? "8px 8px 0 0" : 8 }} />}
                {b.a > 0 && <div className="bg-[#6D4AFF]" style={{ height: `${(b.a / max) * 100}%`, borderRadius: b.f > 0 ? 0 : "8px 8px 0 0" }} />}
              </div>
            ))}
          </div>
          <div className="small muted flex gap-[18px] p-[0_6px]">
            {bars.map((b) => <span className="flex-[1_1_0] text-center" key={b.name}>{b.name}</span>)}
          </div>
          <span className="small muted">{t(methodKey)}</span>
        </section>

        <section className="card dark grow-1" aria-labelledby="fi-h">
          <div className="stack gap-[4px]">
            <h2 id="fi-h" className="h2 text-[16px]">{t("an.why")}</h2>
            <span className="small muted">{t("an.whyNote")}</span>
          </div>
          {importances.map((f) => (
            <div key={f.feature} className="stack gap-[6px]">
              <div className="between text-[14px]"><span>{t(`feat.${f.feature}` as Key)}</span><b className="text-lime">{pct(f.value)}</b></div>
              <div className="track h-[8px] bg-[#34343C]"><span className="bg-lime" style={{ width: `${(f.value / importances[0].value) * 100}%` }} /></div>
            </div>
          ))}
          <span className="small muted">{t("an.error", { p: `${num(errorPct.gradient_boosting, 1)}%`, base: `${num(errorPct.pace, 1)}%` })}</span>
        </section>
      </div>

      <div className="grid [--min:290px]">
        <section className="card" aria-labelledby="hm-h">
          <h2 id="hm-h" className="h3">{t("an.calendar")}</h2>
          <div className="calendar small muted text-center text-[11px]">
            {weekdaysShort().map((d) => <span key={d}>{d}</span>)}
          </div>
          <div className="calendar" role="img" aria-label={t("an.calendarAria", { days: topDays.join(", ") || "—" })}>
            {Array.from({ length: offset }, (_, i) => <div key={`e${i}`} />)}
            {Array.from({ length: dim }, (_, i) => {
              const d = i + 1;
              const c = d > ins.day ? { bg: "var(--surface-2)", fg: "var(--muted)" } : level(daily[d]);
              return <div key={d} style={{ background: c.bg, color: c.fg }} title={d <= ins.day ? money(daily[d]) : t("an.ahead")}>{d}</div>;
            })}
          </div>
          <div className="small muted flex items-center gap-[6px]">{t("an.less")}
            {["var(--track)", "#E3DBFF", "#B9A6FF", "#6D4AFF"].map((c) => <span className="w-[14px] h-[14px] rounded-[4px]" key={c} aria-hidden="true" style={{ background: c }} />)}{t("an.more")}
          </div>
        </section>

        <section className="card" aria-labelledby="cmp-h">
          <h2 id="cmp-h" className="h3">{t("an.compare")}</h2>
          <span className="small muted mt-[-8px]">{t("an.sameDay", { day: ins.day })}</span>
          {!compare.length && <p className="muted small">{t("an.compareEmpty")}</p>}
          {compare.map((c) => (
            <div className="flex items-center gap-[12px] min-h-[44px]" key={c.id}>
              <CategoryTile id={c.id} size={38} />
              <div className="stack flex-1 gap-0"><span className="font-semibold text-[14px]">{catName(c.id)}</span><span className="small muted">{money(c.spent)}</span></div>
              {c.delta === null ? <span className="chip violet">{t("an.new")}</span> :
                <span className={`chip ${c.delta > 0.02 ? "coral" : "lime"} text-[13px]`}>{Math.round(c.delta * 100) === 0 ? "" : c.delta > 0 ? "+" : "−"}{Math.abs(Math.round(c.delta * 100))}%</span>}
            </div>
          ))}
        </section>

        <section className="card violet" aria-labelledby="rep-h">
          <span className="absolute -right-[50px] -bottom-[50px] w-[170px] h-[170px] rounded-[50%] bg-[#8466FF]" aria-hidden="true" />
          <div className="stack gap-[4px] relative">
            <span className="small font-bold text-[#ECE7FF]">{t("an.report")}</span>
            <h2 id="rep-h" className="h2">{t("an.inNumbers", { month: monthName(prev) })}</h2>
          </div>
          {ins.prevSpentTotal > 0 ? <>
            <div className="stack gap-[8px] relative">
              <ReportLine value={money(ins.prevSpentTotal)} text={!ins.budgetTotal || ins.prevSpentTotal <= ins.budgetTotal ? t("an.prevOk") : t("an.prevOver", { sum: money(ins.prevSpentTotal - ins.budgetTotal) })} />
              {growth && growth.growth > 0.05 && <ReportLine value={`+${Math.round(growth.growth * 100)}%`} text={t("an.growth", { cat: catName(growth.id) })} />}
              {subsTotal > 0 && <ReportLine value={money(subsTotal)} text={t("an.subs", { count: tn("payment", ins.subscriptions.length) })} />}
            </div>
            <Link href="/budget" className="btn lime relative self-start">{t("an.whatToDo")}</Link>
          </> : <p className="relative text-[#ECE7FF]">{t("an.noPrev")}</p>}
        </section>
      </div>

      {ins.anomalies.length > 0 && (
        <section className="card" aria-labelledby="an-h">
          <h2 id="an-h" className="h3">{t("an.anomalies", { month: monthLower(today) })}</h2>
          {ins.anomalies.map((a) => (
            <div key={a.tx.id} className="tx-row flex-nowrap">
              <CategoryTile id={a.tx.category} />
              <div className="tx-main"><span className="tx-name">{a.tx.description}</span>
                <span className="small muted">{t("an.anomalyLine", { date: dayMonth(parseDate(a.tx.date)), x: num(Math.round(a.timesUsual)), z: num(a.z, 1) })}</span></div>
              <span className="tx-sum">−{money(a.tx.amount, a.tx.currency)}</span>
            </div>
          ))}
        </section>
      )}
    </>
  );
}

function ReportLine({ value, text }: { value: string; text: string }) {
  return (
    <div className="flex gap-[10px] p-[10px_12px] rounded-[14px] bg-[#5A3AE6] text-[14px] leading-[1.4]">
      <b className="text-lime whitespace-nowrap">{value}</b><span>{text}</span>
    </div>
  );
}
