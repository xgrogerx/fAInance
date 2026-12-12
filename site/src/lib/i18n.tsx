"use client";

/**
 * Язык и тема интерфейса. Выбор хранится в cookie, поэтому сервер сразу отдаёт
 * страницу на нужном языке и в нужной теме, без мигания.
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { DICT, PLURALS, type Key, type PluralKey } from "./dict";

export type Lang = "ru" | "en" | "kk";
export type Theme = "light" | "dark";
export const LANGS: { id: Lang; label: string }[] = [{ id: "ru", label: "RU" }, { id: "en", label: "EN" }, { id: "kk", label: "KZ" }];
const TAGS: Record<Lang, string> = { ru: "ru-RU", en: "en-US", kk: "kk-KZ" };

let current: Lang = "ru";
export const getLang = () => current;
export const localeTag = () => TAGS[current];
/** Для чисел: в браузерах часто нет казахских данных Intl, а разделители в kk такие же, как в ru */
export const numberTag = () => (current === "kk" ? "ru-RU" : TAGS[current]);

export function t(key: Key, params?: Record<string, string | number>): string {
  let s: string = DICT[key]?.[current] ?? DICT[key]?.ru ?? key;
  const startsWithParam = s.startsWith("{");
  if (params) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
  // «{month} шығындары» → «Желтоқсан шығындары»: фраза всегда начинается с заглавной
  return startsWithParam ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s;
}

/** Число со словом в нужной форме: tn("day", 5) → «5 дней», «5 days», «5 күн» */
export function tn(key: PluralKey, n: number): string {
  const forms: string[] = PLURALS[key][current];
  const rule = new Intl.PluralRules(TAGS[current]).select(n);
  const form = current === "ru" ? forms[rule === "one" ? 0 : rule === "few" ? 1 : 2] : current === "en" ? forms[rule === "one" ? 0 : 1] : forms[0];
  return `${n.toLocaleString(numberTag())} ${form}`;
}

function setCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
}

interface Prefs { lang: Lang; setLang: (l: Lang) => void; theme: Theme; toggleTheme: () => void }
const PrefsContext = createContext<Prefs | null>(null);

export function PrefsProvider({ initialLang, initialTheme, children }: { initialLang: Lang; initialTheme: Theme | null; children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const [theme, setTheme] = useState<Theme>(initialTheme ?? "light");
  current = lang; // до отрисовки дочерних компонентов, чтобы t() сразу знал язык

  // Если тему ещё не выбирали, берём тему системы
  useEffect(() => {
    if (!initialTheme && window.matchMedia("(prefers-color-scheme: dark)").matches) setTheme("dark");
  }, [initialTheme]);

  const setLang = useCallback((l: Lang) => {
    current = l;
    setLangState(l);
    setCookie("fainance_lang", l);
    document.documentElement.lang = l;
    document.title = t("app.title");
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((old) => {
      const next = old === "dark" ? "light" : "dark";
      setCookie("fainance_theme", next);
      document.documentElement.dataset.theme = next;
      return next;
    });
  }, []);

  return <PrefsContext.Provider value={{ lang, setLang, theme, toggleTheme }}>{children}</PrefsContext.Provider>;
}

/** Компонент, который вызывает этот хук, перерисуется при смене языка или темы */
export function usePrefs() {
  const c = useContext(PrefsContext);
  if (!c) throw new Error("usePrefs вне PrefsProvider");
  return c;
}
