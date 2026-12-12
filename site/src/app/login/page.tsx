"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Prefs } from "@/components/Prefs";
import type { Key } from "@/lib/dict";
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
    if (mode === "login") call("/api/auth/login", { email, password });
    else call("/api/auth/register", { name, email, password, lang });
  }

  return (
    <div className="auth">
      <section className="auth-art" aria-label={t("auth.about")}>
        <span aria-hidden="true" style={{ position: "absolute", right: -120, bottom: -120, width: 380, height: 380, borderRadius: "50%", background: "#6D4AFF" }} />
        <span aria-hidden="true" style={{ position: "absolute", right: 120, bottom: 160, width: 120, height: 120, borderRadius: "50%", background: "#C6F432" }} />
        <div className="logo" style={{ padding: 0 }}>
          <span className="logo-mark" aria-hidden="true">f</span>
          <span className="logo-text">f<b>AI</b>nance</span>
        </div>
        <div className="stack" style={{ gap: 16, position: "relative", maxWidth: 460 }}>
          <h1 className="num" style={{ fontSize: 40, lineHeight: 1.15 }}>{t("auth.headline")}</h1>
          <p style={{ color: "#D4D4DA", fontSize: 17, lineHeight: 1.5 }}>{t("auth.lead")}</p>
        </div>
        <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0, gap: 10, position: "relative", color: "#D4D4DA" }}>
          <li>{t("auth.f1")}</li>
          <li>{t("auth.f2")}</li>
          <li>{t("auth.f3")}</li>
        </ul>
      </section>

      <div className="auth-form">
        <div className="auth-prefs"><Prefs /></div>
        <form onSubmit={submit} aria-labelledby="auth-h">
          <h2 id="auth-h" className="h1">{mode === "login" ? t("auth.login") : t("auth.signup")}</h2>
          <div className="segmented" role="group" aria-label={t("auth.modeAria")} style={{ alignSelf: "flex-start" }}>
            <button type="button" aria-pressed={mode === "login"} onClick={() => { setMode("login"); setError(null); }}>{t("auth.login")}</button>
            <button type="button" aria-pressed={mode === "signup"} onClick={() => { setMode("signup"); setError(null); }}>{t("auth.signup")}</button>
          </div>
          {mode === "signup" && (
            <label className="field">{t("auth.name")}<input className="input on-bg" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" /></label>
          )}
          <label className="field">{t("auth.email")}<input className="input on-bg" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
          <label className="field">{t("auth.password")}
            <input className="input on-bg" type="password" required minLength={mode === "signup" ? 8 : 1} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} />
            {mode === "signup" && <span className="small muted" style={{ fontWeight: 400 }}>{t("auth.passwordHint")}</span>}
          </label>
          {error && <p className="chip coral" role="alert" style={{ fontSize: 13, whiteSpace: "normal" }}>{t(error)}</p>}
          <button type="submit" className="btn violet" disabled={busy}>{busy ? t("auth.wait") : mode === "login" ? t("auth.enter") : t("auth.create")}</button>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }} className="small muted"><span className="rule" />{t("auth.or")}<span className="rule" /></div>
          <div style={{ display: "flex", gap: 10 }}>
            <button type="button" className="btn" disabled style={{ flex: 1 }}>{t("auth.soon", { name: "Google" })}</button>
            <button type="button" className="btn" disabled style={{ flex: 1 }}>{t("auth.soon", { name: "Telegram" })}</button>
          </div>
          <p className="small muted">{t("auth.note")}</p>
        </form>
      </div>
    </div>
  );
}
