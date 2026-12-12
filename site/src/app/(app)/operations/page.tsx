"use client";

import { useEffect, useMemo, useState } from "react";
import { AddTransactionDialog } from "@/components/AddTransactionDialog";
import { CategoryTile } from "@/components/CategoryTile";
import { Icon } from "@/components/Icon";
import { ImportPanel } from "@/components/ImportPanel";
import { trainCategorizer } from "@/lib/ai/categorizer";
import { useAi } from "@/lib/ai-server";
import { CATEGORIES, catName, EXPENSE_CATEGORIES } from "@/lib/categories";
import { monthKey, monthName, money, parseDate, pct, relativeDay, toRub } from "@/lib/format";
import { t, tn, usePrefs } from "@/lib/i18n";
import { useInsights } from "@/lib/insights";
import { useStore } from "@/lib/store";
import type { CategoryId, Transaction } from "@/lib/types";

type Kind = "all" | "expense" | "income";

export default function Operations() {
  usePrefs();
  const { state, dispatch, today, saving } = useStore();
  const ins = useInsights();
  const { status: aiStatus, accuracy: fetchAccuracy } = useAi();
  const [kind, setKind] = useState<Kind>("all");
  const [q, setQ] = useState("");
  const [account, setAccount] = useState("");
  const [category, setCategory] = useState("");
  const [month, setMonth] = useState(ins.monthKey);
  const [showImport, setShowImport] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [serverAccuracy, setServerAccuracy] = useState<number | null>(null);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("q")) { setQ(p.get("q")!); setMonth(""); }
    if (p.get("import")) setShowImport(true);
  }, []);
  useEffect(() => { if (!toast) return; const tm = setTimeout(() => setToast(""), 3000); return () => clearTimeout(tm); }, [toast]);

  const months = useMemo(() => [...new Set(state.transactions.map((tx) => monthKey(tx.date)))].sort().reverse(), [state.transactions]);

  const list = state.transactions.filter((tx) =>
    (kind === "all" || tx.type === kind) &&
    (!account || tx.accountId === account) &&
    (!category || tx.category === category) &&
    (!month || monthKey(tx.date) === month) &&
    (!q || tx.description.toLowerCase().includes(q.toLowerCase()) || String(tx.amount).includes(q)));

  const groups = list.reduce<{ day: string; items: Transaction[] }[]>((acc, tx) => {
    const last = acc[acc.length - 1];
    if (last && last.day === tx.date) last.items.push(tx); else acc.push({ day: tx.date, items: [tx] });
    return acc;
  }, []);

  // Точность ИИ: модель учится на остальных месяцах и угадывает операции этого месяца, которых не видела
  useEffect(() => {
    if (aiStatus !== "on" || saving) return;
    let alive = true;
    fetchAccuracy(ins.monthKey).then((v) => { if (alive) setServerAccuracy(v); });
    return () => { alive = false; };
  }, [aiStatus, fetchAccuracy, ins.monthKey, state.transactions, state.corrections, saving]);

  const localAccuracy = useMemo(() => {
    const train = state.transactions.filter((tx) => monthKey(tx.date) < ins.monthKey);
    const test = state.transactions.filter((tx) => monthKey(tx.date) === ins.monthKey && tx.type === "expense" && !tx.needsReview);
    if (!test.length) return null;
    const nb = trainCategorizer(train, state.corrections);
    return test.filter((tx) => nb.predict(tx.description)?.category === tx.category).length / test.length;
  }, [state.transactions, state.corrections, ins.monthKey]);
  const accuracy = aiStatus === "on" ? serverAccuracy : localAccuracy;

  const monthLabel = month ? `${monthName(parseDate(`${month}-01`))} ${month.slice(0, 4)}` : t("ops.allTime");

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="h1">{t("nav.operations")}</h1>
          <span className="muted">{monthLabel} · {tn("operation", list.length)}
            {ins.reviewCount ? ` · ${tn("awaiting", ins.reviewCount)}` : ""}</span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <div className="segmented" role="group" aria-label={t("ops.kindAria")}>
            {(["all", "expense", "income"] as Kind[]).map((k) => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{t(`ops.kind.${k}`)}</button>
            ))}
          </div>
          <button type="button" className="btn" onClick={() => setShowImport(true)}><Icon name="upload" size={18} />{t("ops.import")}</button>
          <button type="button" className="btn dark" onClick={() => setDialog(true)}><Icon name="plus" size={18} />{t("ops.add")}</button>
        </div>
      </header>

      {showImport && <ImportPanel onClose={() => setShowImport(false)} onDone={(n) => { setShowImport(false); setMonth(""); setToast(t("ops.imported", { count: tn("operation", n) })); }} />}

      <div className="row" style={{ alignItems: "flex-start" }}>
        <section className="card grow-2" aria-labelledby="list-h" style={{ gap: 8 }}>
          <div className="between">
            <h2 id="list-h" className="h3" style={{ fontSize: 18 }}>{t("ops.list")}</h2>
            <div className="search" style={{ background: "var(--bg)", width: 240 }}>
              <Icon name="search" size={18} />
              <input type="search" aria-label={t("dash.search")} placeholder={t("ops.searchPh")} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
          {!groups.length && <p className="muted" style={{ padding: "20px 0" }}>{state.transactions.length ? t("ops.nothing") : t("dash.noTx")}</p>}
          {groups.slice(0, 40).map((g) => {
            const total = g.items.reduce((a, tx) => a + (tx.type === "income" ? 1 : -1) * toRub(tx.amount, tx.currency), 0);
            return (
              <div key={g.day}>
                <div className="day-head"><span>{relativeDay(g.day, today)}</span><span>{money(total, "RUB", true)}</span></div>
                {g.items.map((tx) => (
                  <div key={tx.id} className="tx-row">
                    <CategoryTile id={tx.category} />
                    <div className="tx-main">
                      <span className="tx-name">{tx.description}</span>
                      {tx.needsReview && editing !== tx.id ? (
                        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                          <span className="chip violet">{t("ops.aiChip", { cat: catName(tx.category) })}{tx.confidence ? ` · ${pct(tx.confidence)}` : ""}</span>
                          <button type="button" className="btn xs ok-btn" onClick={() => dispatch({ type: "confirmTx", id: tx.id })}>{t("ops.right")}</button>
                          <button type="button" className="btn xs soft" onClick={() => setEditing(tx.id)}>{t("ops.other")}</button>
                        </div>
                      ) : editing === tx.id ? (
                        <label className="field" style={{ fontSize: 12 }}>{t("ops.pickCat")}
                          <select className="select" autoFocus defaultValue={tx.category} style={{ minHeight: 36, maxWidth: 260 }}
                            onChange={(e) => { dispatch({ type: "recategorize", id: tx.id, category: e.target.value as CategoryId }); setEditing(null); setToast(t("ops.thanks")); }}
                            onBlur={() => setEditing(null)}>
                            {(tx.type === "income" ? ["income" as CategoryId] : EXPENSE_CATEGORIES).map((c) => <option key={c} value={c}>{catName(c)}</option>)}
                          </select>
                        </label>
                      ) : (
                        <span className="small muted">
                          <button type="button" className="link-btn" onClick={() => setEditing(tx.id)}
                            aria-label={t("ops.changeCat", { cat: catName(tx.category) })}>{catName(tx.category)}</button>
                          {" · "}{state.accounts.find((a) => a.id === tx.accountId)?.name}{tx.oneOff ? ` · ${t("ops.oneOff")}` : ""}
                        </span>
                      )}
                    </div>
                    <span className={`tx-sum ${tx.type === "income" ? "income" : ""}`}>{tx.type === "income" ? "+" : "−"}{money(tx.amount, tx.currency)}</span>
                    <button type="button" className="btn xs soft" aria-label={t("ops.delete", { name: tx.description })} onClick={() => dispatch({ type: "deleteTx", id: tx.id })}><Icon name="trash" size={14} /></button>
                  </div>
                ))}
              </div>
            );
          })}
          {groups.length > 40 && <p className="small muted">{t("ops.more")}</p>}
        </section>

        <div className="grow-1 stack" style={{ gap: 18 }}>
          <section className="card dark" aria-labelledby="learn-h">
            <h2 id="learn-h" className="h2" style={{ fontSize: 16 }}>{t("ops.learnTitle")}</h2>
            <p className="muted" style={{ lineHeight: 1.5 }}>{t("ops.learnText")}</p>
            {accuracy !== null && (
              <div className="stack" style={{ gap: 6 }}>
                <div className="between small"><span className="muted">{t("ops.accuracy")}</span><b style={{ color: "var(--lime)" }}>{pct(accuracy)}</b></div>
                <div className="track" style={{ background: "#34343C" }}><span style={{ width: `${accuracy * 100}%`, background: "var(--lime)" }} /></div>
              </div>
            )}
            <span className="small muted">{tn("correction", state.corrections.length)} · {aiStatus === "on" ? t("ai.on") : t("ai.off")}</span>
          </section>
          <section className="card" aria-labelledby="flt-h">
            <h2 id="flt-h" className="h3">{t("ops.filters")}</h2>
            <label className="field">{t("tx.account")}
              <select className="select" value={account} onChange={(e) => setAccount(e.target.value)}>
                <option value="">{t("ops.allAccounts")}</option>
                {state.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
            <label className="field">{t("tx.category")}
              <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">{t("ops.allCategories")}</option>
                {Object.values(CATEGORIES).map((c) => <option key={c.id} value={c.id}>{catName(c.id)}</option>)}
              </select>
            </label>
            <label className="field">{t("ops.period")}
              <select className="select" value={month} onChange={(e) => setMonth(e.target.value)}>
                <option value="">{t("ops.allTime")}</option>
                {months.map((m) => <option key={m} value={m}>{monthName(parseDate(`${m}-01`))} {m.slice(0, 4)}</option>)}
              </select>
            </label>
          </section>
        </div>
      </div>

      <AddTransactionDialog open={dialog} onClose={() => setDialog(false)} />
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
