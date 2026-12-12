"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Footer } from "@/components/Footer";
import { Prefs } from "@/components/Prefs";
import type { Key } from "@/lib/dict";
import { DEMO } from "@/lib/demo";
import { t, usePrefs } from "@/lib/i18n";

const ERRORS: Record<number, Key> = { 400: "auth.err.invalid", 401: "auth.err.wrong", 409: "auth.err.taken", 429: "auth.err.tooMany" };

/** Вход и регистрация по email и паролю. Google и Telegram подключим позже. */
export default function Login() {
  const { lang } = usePrefs();
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<Key | null>(null);
  const [busy, setBusy] = useState(false);

  async function call(url: string, body: object) {
    setBusy(true); setError(null);
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) { setError(ERRORS[res.status] ?? "auth.err.generic"); setBusy(false); return; }
      router.replace("/");
      router.refresh();
    } catch {
      setError("auth.err.generic");
      setBusy(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (DEMO) { router.replace("/"); return; } // демо без сервера: вход не нужен, данные примера в браузере
    if (mode === "login") call("/api/auth/login", { email, password });
    else call("/api/auth/register", { name, email, password, lang });
  }

  return (
    <div className="auth">
      <section className="auth-art" aria-label={t("auth.about")}>
        <span className="absolute -right-[120px] -bottom-[120px] w-[380px] h-[380px] rounded-[50%] bg-[#6D4AFF]" aria-hidden="true" />
        <span className="absolute right-[120px] bottom-[160px] w-[120px] h-[120px] rounded-[50%] bg-[#C6F432]" aria-hidden="true" />
        <div className="logo p-0">
          <span className="logo-mark" aria-hidden="true">f</span>
          <span className="logo-text">f<b>AI</b>nance</span>
        </div>
        <div className="stack gap-[16px] relative max-w-[460px]">
          <h1 className="num text-[40px] leading-[1.15]">{t("auth.headline")}</h1>
          <p className="text-[#D4D4DA] text-[17px] leading-[1.5]">{t("auth.lead")}</p>
        </div>
        <ul className="stack list-none p-0 m-0 gap-[10px] relative text-[#D4D4DA]">
          <li>{t("auth.f1")}</li>
          <li>{t("auth.f2")}</li>
          <li>{t("auth.f3")}</li>
        </ul>
      </section>

      <div className="auth-form">
        <div className="auth-prefs"><Prefs /></div>
        <form onSubmit={submit} aria-labelledby="auth-h">
          <h2 id="auth-h" className="h1">{mode === "login" ? t("auth.login") : t("auth.signup")}</h2>
          <div className="segmented self-start" role="group" aria-label={t("auth.modeAria")}>
            <button type="button" aria-pressed={mode === "login"} onClick={() => { setMode("login"); setError(null); }}>{t("auth.login")}</button>
            <button type="button" aria-pressed={mode === "signup"} onClick={() => { setMode("signup"); setError(null); }}>{t("auth.signup")}</button>
          </div>
          {mode === "signup" && (
            <label className="field">{t("auth.name")}<input className="input on-bg" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" /></label>
          )}
          <label className="field">{t("auth.email")}<input className="input on-bg" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
          <label className="field">{t("auth.password")}
            <input className="input on-bg" type="password" required minLength={mode === "signup" ? 8 : 1} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} />
            {mode === "signup" && <span className="small muted font-normal">{t("auth.passwordHint")}</span>}
          </label>
          {error && <p className="chip coral text-[13px] whitespace-normal" role="alert">{t(error)}</p>}
          <button type="submit" className="btn violet" disabled={busy}>{busy ? t("auth.wait") : mode === "login" ? t("auth.enter") : t("auth.create")}</button>
          <div className="small muted flex items-center gap-[10px]"><span className="rule" />{t("auth.or")}<span className="rule" /></div>
          <div className="flex gap-[10px]">
            <button type="button" className="btn flex-1" disabled>{t("auth.soon", { name: "Google" })}</button>
            <button type="button" className="btn flex-1" disabled>{t("auth.soon", { name: "Telegram" })}</button>
          </div>
          {DEMO && <p className="ai-hint" role="note">{t("auth.demo")}</p>}
          <p className="small muted">{t("auth.note")}</p>
          <Footer compact />
        </form>
      </div>
    </div>
  );
}
