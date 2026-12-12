"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAi, type Guess } from "@/lib/ai-server";
import { catName } from "@/lib/categories";
import { guessColumns, parseAmount, parseCsv, parseDateCell, templateCsv } from "@/lib/csv";
import { isoDate } from "@/lib/format";
import { t, tn, usePrefs } from "@/lib/i18n";
import { useInsights } from "@/lib/insights";
import { newId, useStore } from "@/lib/store";
import type { Currency, Transaction } from "@/lib/types";
import type { Key } from "@/lib/dict";
import { Icon } from "./Icon";

type Role = "date" | "description" | "amount" | "currency";
const ROLES: Role[] = ["date", "description", "amount", "currency"];

export function ImportPanel({ onClose, onDone }: { onClose: () => void; onDone: (n: number) => void }) {
  const { lang } = usePrefs();
  const { state, dispatch, today } = useStore();
  const { categorizer } = useInsights();
  const { categorize } = useAi();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<string[][]>([]);
  const [map, setMap] = useState<Record<Role, number>>({ date: -1, description: -1, amount: -1, currency: -1 });
  const [bank, setBank] = useState("");
  const [accountId, setAccountId] = useState(state.accounts[0]?.id ?? "");
  const [error, setError] = useState("");
  const [remote, setRemote] = useState<Map<string, Guess> | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  function load(text: string, name: string) {
    const parsed = parseCsv(text);
    if (parsed.length < 2) { setError(t("imp.noRows")); return; }
    setError("");
    setFileName(name);
    setRows(parsed);
    const tpl = state.importTemplates.find((x) => x.name.toLowerCase() === bank.trim().toLowerCase());
    const g = guessColumns(parsed[0]);
    setMap(tpl ? { date: tpl.date, description: tpl.description, amount: tpl.amount, currency: tpl.currency ?? -1 } : g);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!/\.csv$/i.test(f.name)) { setError(t("imp.onlyCsv")); return; }
    load(await f.text(), f.name);
    e.target.value = "";
  }

  function downloadTemplate() {
    const blob = new Blob(["﻿" + templateCsv(lang, isoDate(today))], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "fainance-template.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const header = rows[0] ?? [];
  const body = useMemo(() => rows.slice(1), [rows]);
  const accCurrency = state.accounts.find((a) => a.id === accountId)?.currency ?? "RUB";

  // Строки файла → операции (без категорий)
  const base = useMemo(() => {
    if (map.date < 0 || map.description < 0 || map.amount < 0) return [];
    return body.flatMap((r) => {
      const date = parseDateCell(r[map.date] ?? "");
      const value = parseAmount(r[map.amount] ?? "");
      const description = (r[map.description] ?? "").trim().slice(0, 200);
      if (!date || value === null || value === 0 || !description) return [];
      const cur = (map.currency >= 0 ? (r[map.currency] ?? "").toUpperCase() : accCurrency) as Currency;
      const currency: Currency = ["RUB", "KZT", "USD"].includes(cur) ? cur : accCurrency;
      return [{ date, description, amount: Math.abs(value), currency, type: value < 0 ? "expense" as const : "income" as const }];
    });
  }, [body, map, accCurrency]);

  // Категории для расходов: наивный Байес на сервере, пока ждём ответа, быстрая версия в браузере
  useEffect(() => {
    const texts = [...new Set(base.filter((b) => b.type === "expense").map((b) => b.description))];
    if (!texts.length) return;
    let alive = true;
    setAiBusy(true);
    categorize(texts).then((res) => {
      if (!alive) return;
      setRemote(res ? new Map(texts.map((x, i) => [x, res[i]])) : null);
      setAiBusy(false);
    });
    return () => { alive = false; };
  }, [base, categorize]);

  const parsed: Transaction[] = useMemo(() => base.map((b) => {
    const guess = b.type === "expense" ? remote?.get(b.description) ?? categorizer.predict(b.description) : null;
    return {
      ...b, id: newId(), accountId,
      category: b.type === "income" ? "income" : guess && guess.category !== "income" ? guess.category : "groceries",
      needsReview: b.type === "expense", confidence: guess?.confidence,
    };
  }), [base, remote, categorizer, accountId]);

  function commit() {
    dispatch({ type: "importTx", txs: parsed, template: bank.trim()
      ? { name: bank.trim(), date: map.date, description: map.description, amount: map.amount, currency: map.currency >= 0 ? map.currency : null }
      : undefined });
    onDone(parsed.length);
  }

  const roleLabel = (r: Role) => t(`imp.role.${r}` as Key);
  const colName = (h: string, i: number) => h || t("imp.column", { n: i + 1 });
  const step = rows.length ? 2 : 1;
  const examples = parsed.filter((x) => x.type === "expense").slice(0, 3);
  return (
    <section className="card" aria-labelledby="imp-h">
      <div className="between">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div aria-hidden="true" className="tile" style={{ width: 44, height: 44, borderRadius: 14, background: "var(--violet-soft)", color: "var(--violet-ink)" }}><Icon name="upload" size={22} /></div>
          <div className="stack" style={{ gap: 0 }}>
            <h2 id="imp-h" className="h3" style={{ fontSize: 18 }}>{t("imp.title")}</h2>
            <span className="small muted">{fileName ? `${fileName} · ${tn("row", body.length)}` : t("imp.anyBank")}</span>
          </div>
        </div>
        <ol className="steps">
          <li className={step > 1 ? "done" : "active"}>{t("imp.step1")}</li>
          <li className={step === 2 ? "active" : ""}>{t("imp.step2")}</li>
          <li>{t("imp.step3")}</li>
        </ol>
      </div>

      {step === 1 && (
        <div className="stack">
          <div className="row" style={{ gap: 12 }}>
            <label className="field" style={{ flex: "1 1 200px" }}>{t("imp.bank")}
              <input className="input" value={bank} onChange={(e) => setBank(e.target.value)} placeholder={t("imp.bankPh")} list="banks" />
              <datalist id="banks">{state.importTemplates.map((x) => <option key={x.name} value={x.name} />)}</datalist>
            </label>
            <label className="field" style={{ flex: "1 1 200px" }}>{t("imp.toAccount")}
              <select className="select" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {state.accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
              </select>
            </label>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={onFile} />
            <button type="button" className="btn violet" disabled={!state.accounts.length} onClick={() => fileRef.current?.click()}><Icon name="upload" size={18} />{t("imp.choose")}</button>
            <button type="button" className="btn soft" onClick={downloadTemplate}>{t("imp.template")}</button>
            <button type="button" className="btn soft" onClick={onClose}>{t("common.cancel")}</button>
          </div>
          {!state.accounts.length && <p className="chip coral" role="alert" style={{ alignSelf: "flex-start", whiteSpace: "normal" }}>{t("tx.noAccounts")}</p>}
          {error && <p className="chip coral" role="alert" style={{ alignSelf: "flex-start", fontSize: 13, whiteSpace: "normal" }}>{error}</p>}
        </div>
      )}

      {step === 2 && (
        <>
          <div className="table-wrap">
            <table style={{ minWidth: 640 }}>
              <thead>
                <tr>{header.map((h, i) => {
                  const role = ROLES.find((r) => map[r] === i);
                  return (
                    <th key={i}>
                      <label className="field col-role">
                        {role ? roleLabel(role) : t("imp.unused")}
                        <select className="select" value={role ?? ""}
                          onChange={(e) => {
                            const next = e.target.value as Role | "";
                            setMap((m) => {
                              const out = { ...m };
                              for (const r of ROLES) if (out[r] === i) out[r] = -1;
                              if (next) out[next] = i;
                              return out;
                            });
                          }}>
                          <option value="">{colName(h, i)}: {t("imp.unused").toLowerCase()}</option>
                          {ROLES.map((r) => <option key={r} value={r}>{colName(h, i)}: {roleLabel(r).toLowerCase()}</option>)}
                        </select>
                      </label>
                    </th>
                  );
                })}</tr>
              </thead>
              <tbody>{body.slice(0, 4).map((r, i) => <tr key={i}>{header.map((_, j) => <td key={j}>{r[j]}</td>)}</tr>)}</tbody>
            </table>
          </div>
          {parsed.length > 0 && (
            <p className="ai-hint" aria-live="polite">
              {aiBusy ? t("imp.aiWorking") : t("imp.aiHint", {
                list: examples.map((x) => `${x.description} → ${catName(x.category)}`).join(", "),
                more: parsed.length > 3 ? t("imp.andMore") : "",
              })}
            </p>
          )}
          <div className="between">
            <span className="small muted">{bank.trim() ? t("imp.remember", { bank: bank.trim() }) : t("imp.rememberHint")}</span>
            <div style={{ display: "flex", gap: 10 }}>
              <button type="button" className="btn soft" onClick={() => { setRows([]); setFileName(""); setRemote(null); }}>{t("common.back")}</button>
              <button type="button" className="btn violet" disabled={!parsed.length || aiBusy} onClick={commit}>
                {t("imp.commit", { count: tn("operation", parsed.length) })}
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
