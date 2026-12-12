import type { Currency } from "./types";

/** Курсы к рублю. Источник курсов пока не выбран (открытый вопрос в плане), поэтому фиксированные. */
export const RATES: Record<Currency, number> = { RUB: 1, KZT: 0.19, USD: 92 };
export const SYMBOL: Record<Currency, string> = { RUB: "₽", KZT: "₸", USD: "$" };

export const toRub = (amount: number, currency: Currency) => amount * RATES[currency];

export function money(value: number, currency: Currency = "RUB", sign = false): string {
  const abs = Math.round(Math.abs(value)).toLocaleString("ru-RU").replace(/,/g, " ");
  const prefix = sign ? (value < 0 ? "−" : "+") : value < 0 ? "−" : "";
  return `${prefix}${abs} ${SYMBOL[currency]}`;
}

export const pct = (v: number) => `${Math.round(v * 100)}%`;

const MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const MONTHS_NOM = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const MONTHS_PREP = ["январе", "феврале", "марте", "апреле", "мае", "июне", "июле", "августе", "сентябре", "октябре", "ноябре", "декабре"];
const MONTHS_INSTR = ["январём", "февралём", "мартом", "апрелем", "маем", "июнем", "июлем", "августом", "сентябрём", "октябрём", "ноябрём", "декабрём"];
const WEEKDAYS = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];

export const parseDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const monthKey = (iso: string) => iso.slice(0, 7);
export const daysInMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();

export const monthName = (d: Date) => MONTHS_NOM[d.getMonth()];
export const monthInstr = (d: Date) => MONTHS_INSTR[d.getMonth()];
export const monthPrep = (d: Date) => MONTHS_PREP[d.getMonth()];
export const dayMonth = (d: Date) => `${d.getDate()} ${MONTHS_GEN[d.getMonth()]}`;
export const weekday = (d: Date) => WEEKDAYS[d.getDay()];
export const monthYearGen = (d: Date) => `${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}`;

export function relativeDay(iso: string, today: Date): string {
  const d = parseDate(iso);
  const diff = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - d.getTime()) / 86400000);
  if (diff === 0) return `Сегодня, ${dayMonth(d)}`;
  if (diff === 1) return `Вчера, ${dayMonth(d)}`;
  return dayMonth(d);
}

export function plural(n: number, one: string, few: string, many: string) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}
