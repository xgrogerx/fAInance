"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AccountDialog } from "@/components/AccountDialog";
import { AddTransactionDialog } from "@/components/AddTransactionDialog";
import { AdviceCard } from "@/components/AdviceCard";
import { CategoryTile } from "@/components/CategoryTile";
import { Icon } from "@/components/Icon";
import { CATEGORIES, catName } from "@/lib/categories";
import { dayMonth, money, monthLower, monthShort, pct, relativeDay, toRub, weekday } from "@/lib/format";
import { t, tn, usePrefs } from "@/lib/i18n";
import { useInsights } from "@/lib/insights";
import { DEMO } from "@/lib/demo";
import { useStore } from "@/lib/store";
import type { TxType } from "@/lib/types";

export default function Dashboard() {
  usePrefs();
  const { state, dispatch } = useStore();
  const ins = useInsights();
  const router = useRouter();
  const [dialog, setDialog] = useState<TxType | null>(null);
  const [accDialog, setAccDialog] = useState(false);
  const [q, setQ] = useState("");

  const today = ins.today;
  const nextPay = [5, 20].map((d) => new Date(today.getFullYear(), today.getMonth(), d)).find((d) => d > today)
    ?? new Date(today.getFullYear(), today.getMonth() + 1, 5);
  const toPay = Math.ceil((nextPay.getTime() - today.getTime()) / 86400000);

  const spentPct = ins.budgetTotal ? ins.spentTotal / ins.budgetTotal : 0;
  const forecastPct = ins.budgetTotal ? ins.forecastTotal / ins.budgetTotal : 0;
  const reserve = ins.budgetTotal - ins.forecastTotal;
  const topRisk = [...ins.categories].filter((c) => c.limit && c.spent <= c.limit).sort((a, b) => b.risk - a.risk)[0];

  const slices = ins.categories.filter((c) => c.spent > 0).sort((a, b) => b.spent - a.spent);
  let acc = 0;
  const gradient = slices.map((c) => {
    const from = acc; acc += c.spent / ins.spentTotal * 100;
    return `${CATEGORIES[c.id].chart} ${from}% ${acc}%`;
  }).join(", ");
  const used = new Set(state.transactions.map((tx) => tx.accountId));
  const shownAdvice = Math.min(ins.advice.length, 3);

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="h1">{t("dash.hello", { name: state.userName })}</h1>
          <span className="muted">{weekday(today)}, {dayMonth(today)} · {t("dash.toPayday", { count: tn("day", toPay) })}</span>
        </div>
        <div className="flex flex-wrap gap-[10px] items-center">
          <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); router.push(`/operations?q=${encodeURIComponent(q)}`); }}>
            <Icon name="search" size={18} />
            <input type="search" aria-label={t("dash.search")} placeholder={t("dash.search")} value={q} onChange={(e) => setQ(e.target.value)} />
          </form>
          <button type="button" className="btn icon-btn" aria-label={t("dash.logout")} title={t("dash.logout")} onClick={async () => { if (!DEMO) await fetch("/api/auth/logout", { method: "POST" }); router.replace("/login"); router.refresh(); }}><Icon name="logout" /></button>
          <div aria-hidden="true" className="tile avatar">{state.userName[0]}</div>
        </div>
      </header>

      <div className="row">
        <section className="card grow-2" aria-labelledby="acc-h">
          <div className="between items-end">
            <div className="stack gap-[4px]">
              <h2 id="acc-h" className="label">{t("dash.total")}</h2>
              <span className="num text-[32px]">{money(ins.balanceRub)}</span>
            </div>
            <span className={`chip ${ins.monthNet >= 0 ? "lime" : "coral"} text-[13px] p-[6px_12px]`}>
              {t("dash.monthNet", { sum: money(ins.monthNet, "RUB", true) })}
            </span>
          </div>
          <div className="grid [--min:170px]">
            {state.accounts.map((a) => (
              <div key={a.id} className={`acc ${a.tone}`}>
                <div className="between flex-nowrap items-start">
                  <span className="small opacity-[0.85] font-semibold">{a.name}{a.mask ? ` · ••${a.mask}` : ""}</span>
                  {!used.has(a.id) && (
                    <button type="button" className="acc-del" aria-label={t("acc.delete", { name: a.name })} title={t("acc.delete", { name: a.name })}
                      onClick={() => dispatch({ type: "deleteAccount", id: a.id })}><Icon name="trash" size={14} /></button>
                  )}
                </div>
                <div className="stack gap-0">
                  <span className="num text-[20px]">{money(a.balance, a.currency)}</span>
                  {a.currency !== "RUB" && <span className="small opacity-[0.85]">≈ {money(toRub(a.balance, a.currency))}</span>}
                </div>
              </div>
            ))}
            <button type="button" className="acc add" onClick={() => setAccDialog(true)} aria-label={t("acc.addAria")}>
              <Icon name="plus" size={22} /><span>{t("acc.add")}</span>
            </button>
          </div>
        </section>

        <section className="card grow-1" aria-labelledby="exp-h">
          <div className="between">
            <h2 id="exp-h" className="label">{t("dash.expenses", { month: monthLower(today) })}</h2>
            <span className="chip violet">{t("dash.aiForecast")}</span>
          </div>
          <div className="flex items-baseline gap-[10px] flex-wrap">
            <span className="num text-[28px]">{money(ins.spentTotal)}</span>
            <span className="muted">{t("dash.byMonthEnd")} <b className="text-violet-ink">{money(ins.forecastTotal)}</b></span>
          </div>
          <div className="stack gap-[8px]">
            <div className="track lg" role="img" aria-label={t("dash.trackAria", { a: pct(spentPct), b: pct(forecastPct) })}>
              <span style={{ width: `${Math.min(forecastPct, 1) * 100}%`, background: forecastPct > 1 ? "#FFC9B8" : "#D9CFFF" }} />
              <span style={{ width: `${Math.min(spentPct, 1) * 100}%`, background: spentPct > 1 ? "var(--coral)" : "var(--violet)" }} />
            </div>
            <div className="between small muted"><span>{t("dash.spentPct", { p: pct(spentPct) })}</span><span>{t("dash.budget", { sum: money(ins.budgetTotal) })}</span></div>
          </div>
          <p className="tint-box">
            {!ins.budgetTotal ? t("dash.noLimits") : reserve >= 0 ? t("dash.inBudget", { sum: money(reserve) }) : t("dash.overBudget", { sum: money(-reserve) })}
            {topRisk && topRisk.risk > 0.4 ? t("dash.mainRisk", { cat: catName(topRisk.id) }) : ""}
          </p>
        </section>
      </div>

      <div className="flex flex-wrap gap-[10px]">
        <button type="button" className="btn dark" onClick={() => setDialog("expense")}><Icon name="minus" size={18} stroke={2.4} />{t("dash.btnExpense")}</button>
        <button type="button" className="btn" onClick={() => setDialog("income")}><Icon name="plus" size={18} stroke={2.4} />{t("dash.btnIncome")}</button>
        <Link href="/operations?import=1" className="btn"><Icon name="upload" size={18} />{t("dash.btnImport")}</Link>
        <Link href="/budget?new=1" className="btn"><Icon name="target" size={18} />{t("dash.btnGoal")}</Link>
      </div>

      <section className="stack" aria-labelledby="ai-h">
        <div className="between items-baseline">
          <h2 id="ai-h" className="h2">{t("dash.aiNoticed")}</h2>
          {shownAdvice > 0 && <span className="muted small">{t("dash.adviceCount", { count: tn("advice", shownAdvice) })}</span>}
        </div>
        {ins.advice.length ? (
          <div className="grid">{ins.advice.slice(0, 3).map((a) => <AdviceCard key={a.id} a={a} />)}</div>
        ) : <p className="muted">{state.transactions.length ? t("dash.noAdvice") : t("dash.noData")}</p>}
      </section>

      <div className="grid [--min:300px]">
        <section className="card" aria-labelledby="pie-h">
          <h2 id="pie-h" className="h3">{t("dash.whereMoney")}</h2>
          {ins.spentTotal === 0 ? <p className="muted">{t("dash.whereEmpty")}</p> : <div className="flex items-center gap-[18px] flex-wrap">
            <div className="donut w-[130px] h-[130px]" role="img" style={{ background: `conic-gradient(${gradient})` }}
              aria-label={slices.map((c) => `${catName(c.id)} ${pct(c.spent / ins.spentTotal)}`).join(", ")}>
              <div className="inset-[22px] bg-surface"><span className="small muted">{t("dash.totalSmall")}</span><b>{money(ins.spentTotal)}</b></div>
            </div>
            <div className="legend flex-[1_1_120px]">
              {slices.slice(0, 5).map((c) => (
                <span key={c.id}><span className="dot" style={{ background: CATEGORIES[c.id].chart }} />{catName(c.id)} {pct(c.spent / ins.spentTotal)}</span>
              ))}
            </div>
          </div>}
        </section>

        <section className="card gap-[6px]" aria-labelledby="ops-h">
          <div className="between"><h2 id="ops-h" className="h3">{t("dash.recent")}</h2><Link className="font-bold" href="/operations">{t("dash.all")}</Link></div>
          {!state.transactions.length && <p className="muted p-[12px_0]">{t("dash.noTx")}</p>}
          {state.transactions.slice(0, 5).map((tx) => (
            <div key={tx.id} className="tx-row flex-nowrap">
              <CategoryTile id={tx.category} size={40} />
              <div className="tx-main"><span className="tx-name">{tx.description}</span>
                <span className="small muted">{catName(tx.category)} · {relativeDay(tx.date, today).split(",")[0]}</span></div>
              <span className={`tx-sum ${tx.type === "income" ? "income" : ""}`}>{tx.type === "income" ? "+" : "−"}{money(tx.amount, tx.currency)}</span>
            </div>
          ))}
        </section>

        <section className="card gap-[6px]" aria-labelledby="pay-h">
          <h2 id="pay-h" className="h3">{t("dash.upcoming")}</h2>
          {ins.upcoming.slice(0, 4).map((p) => (
            <div className="flex items-center gap-[12px] min-h-[54px]" key={p.name}>
              <div className="date-chip">
                <b>{p.date.getDate()}</b><span className="muted text-[11px]">{monthShort(p.date)}</span>
              </div>
              <span className="flex-1 font-semibold">{p.name}</span>
              <b>{money(p.amount)}</b>
            </div>
          ))}
          <span className="small muted">{ins.upcoming.length ? t("dash.upcomingFound") : t("dash.upcomingEmpty")}</span>
        </section>
      </div>

      <AddTransactionDialog open={dialog !== null} initialType={dialog ?? "expense"} onClose={() => setDialog(null)} />
      <AccountDialog open={accDialog} onClose={() => setAccDialog(false)} />
    </>
  );
}
