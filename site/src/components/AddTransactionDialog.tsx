"use client";

import { useEffect, useRef, useState } from "react";
import { useAi, type Guess } from "@/lib/ai-server";
import { catName, EXPENSE_CATEGORIES } from "@/lib/categories";
import { isoDate, pct } from "@/lib/format";
import { t, usePrefs } from "@/lib/i18n";
import { useInsights } from "@/lib/insights";
import { newId, useStore } from "@/lib/store";
import type { CategoryId, Currency, TxType } from "@/lib/types";
import { Icon } from "./Icon";

export function AddTransactionDialog({ open, initialType = "expense", onClose }: {
  open: boolean; initialType?: TxType; onClose: () => void;
}) {
  usePrefs();
  const ref = useRef<HTMLDialogElement>(null);
  const { state, dispatch, today } = useStore();
  const { categorizer } = useInsights();
  const { categorize } = useAi();
  const [type, setType] = useState<TxType>(initialType);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(isoDate(today));
  const [accountId, setAccountId] = useState(state.accounts[0]?.id ?? "");
  const [category, setCategory] = useState<CategoryId | "">("");
  const [touched, setTouched] = useState(false);
  const [remote, setRemote] = useState<{ text: string; guess: Guess } | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { setType(initialType); d.showModal(); }
    if (!open && d.open) d.close();
  }, [open, initialType]);

  useEffect(() => {
    if (!state.accounts.some((a) => a.id === accountId)) setAccountId(state.accounts[0]?.id ?? "");
  }, [state.accounts, accountId]);

  // Категорию предлагает наивный Байес на сервере (Python); пока ждём ответа, работает быстрая версия в браузере
  const text = description.trim();
  useEffect(() => {
    if (type !== "expense" || text.length < 3) return;
    const timer = setTimeout(async () => {
      const res = await categorize([text]);
      if (res?.[0]) setRemote({ text, guess: res[0] });
    }, 350);
    return () => clearTimeout(timer);
  }, [text, type, categorize]);

  const local = type === "expense" && text.length > 2 ? categorizer.predict(text) : null;
  const guess = remote?.text === text ? remote.guess : local ? { ...local, source: "naive_bayes" as const } : null;
  const suggested = guess && guess.category !== "income" ? guess : null;
  const finalCategory: CategoryId = type === "income" ? "income" : (touched && category) || suggested?.category || "groceries";
  const currency: Currency = state.accounts.find((a) => a.id === accountId)?.currency ?? "RUB";

  function reset() {
    setAmount(""); setDescription(""); setCategory(""); setTouched(false); setDate(isoDate(today)); setRemote(null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(amount.replace(",", ".").replace(/\s/g, ""));
    if (!value || value <= 0 || !text || !accountId) return;
    dispatch({ type: "addTx", tx: {
      id: newId(), date, description: text, amount: value, currency, type, category: finalCategory, accountId,
    }});
    // Если пользователь выбрал категорию не ту, что предложил ИИ, это правка: модель на ней дообучится
    if (touched && suggested && category && category !== suggested.category)
      dispatch({ type: "learn", description: text, category });
    reset();
    onClose();
  }

  return (
    <dialog ref={ref} className="modal" onClose={onClose} aria-labelledby="add-h">
      <form className="modal-body" onSubmit={submit}>
        <div className="between">
          <h2 id="add-h" className="h2">{t("tx.new")}</h2>
          <button type="button" className="btn soft icon-btn" aria-label={t("common.close")} onClick={onClose}><Icon name="close" /></button>
        </div>
        {!state.accounts.length && <p className="chip coral" role="alert" style={{ whiteSpace: "normal" }}>{t("tx.noAccounts")}</p>}
        <div className="segmented" role="group" aria-label={t("tx.type")} style={{ alignSelf: "flex-start" }}>
          <button type="button" aria-pressed={type === "expense"} onClick={() => setType("expense")}>{t("tx.expense")}</button>
          <button type="button" aria-pressed={type === "income"} onClick={() => setType("income")}>{t("tx.income")}</button>
        </div>
        <div className="row" style={{ gap: 12 }}>
          <label className="field" style={{ flex: "2 1 160px" }}>{t("tx.amount")}
            <input className="input" inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" autoFocus />
          </label>
          <label className="field" style={{ flex: "1 1 120px" }}>{t("tx.date")}
            <input className="input" type="date" required value={date} max={isoDate(today)} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        <label className="field">{t("tx.description")}
          <input className="input" required maxLength={200} value={description} onChange={(e) => setDescription(e.target.value)}
            placeholder={type === "expense" ? t("tx.descExpensePh") : t("tx.descIncomePh")} />
        </label>
        <div className="row" style={{ gap: 12 }}>
          <label className="field" style={{ flex: "1 1 160px" }}>{t("tx.account")}
            <select className="select" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {state.accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
            </select>
          </label>
          {type === "expense" && (
            <label className="field" style={{ flex: "1 1 160px" }}>{t("tx.category")}
              <select className="select" value={finalCategory} onChange={(e) => { setCategory(e.target.value as CategoryId); setTouched(true); }}>
                {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{catName(c)}</option>)}
              </select>
            </label>
          )}
        </div>
        {suggested && !touched && (
          <p className="ai-hint">{suggested.source === "correction"
            ? t("tx.aiRemembered", { cat: catName(suggested.category) })
            : t("tx.aiSuggests", { cat: catName(suggested.category), p: pct(suggested.confidence) })}</p>
        )}
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button type="button" className="btn soft" onClick={onClose}>{t("common.cancel")}</button>
          <button type="submit" className="btn violet" disabled={!state.accounts.length}>{t("common.add")}</button>
        </div>
      </form>
    </dialog>
  );
}
