"use client";

import { LANGS, t, usePrefs } from "@/lib/i18n";
import { Icon } from "./Icon";

/** Переключатели языка и темы */
export function Prefs({ onDark = false }: { onDark?: boolean }) {
  const { lang, setLang, theme, toggleTheme } = usePrefs();
  return (
    <div className={`prefs ${onDark ? "on-dark" : ""}`}>
      <div className="lang-switch" role="group" aria-label={t("prefs.langAria")}>
        {LANGS.map((l) => (
          <button key={l.id} type="button" aria-pressed={lang === l.id} onClick={() => setLang(l.id)}>{l.label}</button>
        ))}
      </div>
      <button type="button" className="theme-btn" onClick={toggleTheme} aria-label={theme === "dark" ? t("prefs.toLight") : t("prefs.toDark")} title={theme === "dark" ? t("prefs.toLight") : t("prefs.toDark")}>
        <Icon name={theme === "dark" ? "sun" : "moon"} size={18} />
      </button>
    </div>
  );
}
