import { getLang, localeTag, numberTag, t } from "./i18n";
import type { Currency } from "./types";

/** Курсы к рублю. Источник курсов пока не выбран (открытый вопрос в плане), поэтому фиксированные. */
export const RATES: Record<Currency, number> = { RUB: 1, KZT: 0.19, USD: 92 };
export const SYMBOL: Record<Currency, string> = { RUB: "₽", KZT: "₸", USD: "$" };

export const toRub = (amount: number, currency: Currency) => amount * RATES[currency];

export function money(value: number, currency: Currency = "RUB", sign = false): string {
  const abs = Math.round(Math.abs(value)).toLocaleString(numberTag());
  const prefix = sign ? (value < 0 ? "−" : "+") : value < 0 ? "−" : "";
  return currency === "USD" && getLang() === "en" ? `${prefix}$${abs}` : `${prefix}${abs} ${SYMBOL[currency]}`;
}

export const pct = (v: number) => `${Math.round(v * 100)}%`;
export const num = (v: number, digits = 0) => v.toLocaleString(numberTag(), { maximumFractionDigits: digits });

export const parseDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const monthKey = (iso: string) => iso.slice(0, 7);
export const daysInMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();

const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(localeTag(), o).format(d);
const cap = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

// Казахские названия задаём сами: во многих браузерах Intl не знает kk и пишет «M12»
const KK_MONTHS = ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"];
const KK_MONTHS_SHORT = ["қаң", "ақп", "нау", "сәу", "мам", "мау", "шіл", "там", "қыр", "қаз", "қар", "жел"];
const KK_DAYS = ["жексенбі", "дүйсенбі", "сейсенбі", "сәрсенбі", "бейсенбі", "жұма", "сенбі"];
const KK_DAYS_SHORT = ["Жс", "Дс", "Сс", "Ср", "Бс", "Жм", "Сб"];
const kk = () => getLang() === "kk";

/** «Декабрь» / «December» / «Желтоқсан» */
export const monthName = (d: Date) => cap(kk() ? KK_MONTHS[d.getMonth()] : fmt(d, { month: "long" }));
/** месяц внутри предложения: «декабрь» / «December» / «желтоқсан» */
export const monthLower = (d: Date) =>
  getLang() === "en" ? monthName(d) : kk() ? KK_MONTHS[d.getMonth()] : fmt(d, { month: "long" }).toLocaleLowerCase(localeTag());
export const monthShort = (d: Date) => cap(kk() ? KK_MONTHS_SHORT[d.getMonth()] : fmt(d, { month: "short" }).replace(".", ""));
/** «3 декабря» / «December 3» / «3 желтоқсан» */
export const dayMonth = (d: Date) => (kk() ? `${d.getDate()} ${KK_MONTHS[d.getMonth()]}` : fmt(d, { day: "numeric", month: "long" }));
export const fullDate = (d: Date) =>
  kk() ? `${d.getFullYear()} ж. ${d.getDate()} ${KK_MONTHS[d.getMonth()]}` : fmt(d, { day: "numeric", month: "long", year: "numeric" });
export const weekday = (d: Date) => cap(kk() ? KK_DAYS[d.getDay()] : fmt(d, { weekday: "long" }));
/** Пн…Вс на языке интерфейса */
export const weekdaysShort = () =>
  Array.from({ length: 7 }, (_, i) => (kk() ? KK_DAYS_SHORT[(i + 1) % 7] : cap(fmt(new Date(2024, 0, 1 + i), { weekday: "short" }))));

export function relativeDay(iso: string, today: Date): string {
  const d = parseDate(iso);
  const diff = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - d.getTime()) / 86400000);
  if (diff === 0) return t("day.today", { date: dayMonth(d) });
  if (diff === 1) return t("day.yesterday", { date: dayMonth(d) });
  return dayMonth(d);
}
