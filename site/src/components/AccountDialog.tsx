"use client";

import { useEffect, useRef, useState } from "react";
import { t, usePrefs } from "@/lib/i18n";
import { newId, useStore } from "@/lib/store";
import type { Account, Currency } from "@/lib/types";
import { Icon } from "./Icon";

const TONES: Account["tone"][] = ["dark", "violet", "lime"];

/** Добавление счёта: карта, наличные, депозит в любой из трёх валют */
export function AccountDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { lang } = usePrefs();
  const ref = useRef<HTMLDialogElement>(null);
  const { state, dispatch } = useStore();
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState<Currency>(lang === "kk" ? "KZT" : "RUB");
  const [balance, setBalance] = useState("");
  const [mask, setMask] = useState("");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(balance.replace(",", ".").replace(/\s/g, "") || 0);
    if (!name.trim() || !Number.isFinite(value)) return;
    dispatch({ type: "addAccount", account: {
      id: newId(), name: name.trim(), currency, balance: value, tone: TONES[state.accounts.length % TONES.length],
      ...(/^\d{4}$/.test(mask) ? { mask } : {}),
    }});
    setName(""); setBalance(""); setMask("");
    onClose();
  }

  return (
    <dialog ref={ref} className="modal" onClose={onClose} aria-labelledby="acc-new-h">
      <form className="modal-body" onSubmit={submit}>
        <div className="between">
          <h2 id="acc-new-h" className="h2">{t("acc.new")}</h2>
          <button type="button" className="btn soft icon-btn" aria-label={t("common.close")} onClick={onClose}><Icon name="close" /></button>
        </div>
        <label className="field">{t("acc.name")}
          <input className="input" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("acc.namePh")} autoFocus />
        </label>
        <div className="row" style={{ gap: 12 }}>
          <label className="field" style={{ flex: "1 1 120px" }}>{t("acc.currency")}
            <select className="select" value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
              <option value="RUB">RUB ₽</option><option value="KZT">KZT ₸</option><option value="USD">USD $</option>
            </select>
          </label>
          <label className="field" style={{ flex: "2 1 160px" }}>{t("acc.balance")}
            <input className="input" inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} placeholder="0" />
          </label>
        </div>
        <label className="field">{t("acc.mask")} ({t("common.optional")})
          <input className="input" inputMode="numeric" maxLength={4} pattern="\d{4}" value={mask} onChange={(e) => setMask(e.target.value.replace(/\D/g, ""))} placeholder="4521" />
        </label>
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button type="button" className="btn soft" onClick={onClose}>{t("common.cancel")}</button>
          <button type="submit" className="btn violet">{t("acc.create")}</button>
        </div>
      </form>
    </dialog>
  );
}
