/** Преобразование данных для базы и счета нового пользователя */
import type { Prisma } from "./generated/prisma/client";
import { newId } from "./shared/actions";
import type { Transaction } from "./shared/types";

type Tx = Prisma.TransactionClient;
export const day = (d: Date) => d.toISOString().slice(0, 10);
export const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

export const txRow = (userId: string, t: Transaction) => ({
  id: t.id, userId, accountId: t.accountId, date: toDate(t.date), description: t.description, amount: t.amount,
  currency: t.currency, type: t.type, category: t.category, needsReview: !!t.needsReview, confidence: t.confidence ?? null, oneOff: !!t.oneOff,
});

const STARTER = {
  ru: { card: "Основная карта", cash: "Наличные", currency: "RUB" },
  en: { card: "Main card", cash: "Cash", currency: "RUB" },
  kk: { card: "Негізгі карта", cash: "Қолма-қол ақша", currency: "KZT" },
} as const;

/** Новый пользователь начинает с пустой карты и наличных; дальше счета можно добавлять на главной */
export async function createStarterAccounts(db: Tx, userId: string, lang: keyof typeof STARTER) {
  const s = STARTER[lang];
  await db.account.createMany({ data: [
    { id: newId(), userId, name: s.card, currency: s.currency, balance: 0, tone: "dark", position: 0 },
    { id: newId(), userId, name: s.cash, currency: s.currency, balance: 0, tone: "lime", position: 1 },
  ] });
}
