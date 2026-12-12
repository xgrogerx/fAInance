/**
 * Действия пользователя. Один и тот же список используют браузер (мгновенно обновляет экран)
 * и сервер (сохраняет в PostgreSQL). Схемы zod проверяют всё, что приходит от браузера.
 */
import { z } from "zod";

const id = z.string().min(4).max(64).regex(/^[A-Za-z0-9_-]+$/);
const money = z.number().finite().nonnegative().max(1e11);
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const categoryId = z.enum(["groceries", "cafe", "transport", "subscriptions", "fun", "tech", "home", "health", "income"]);
const currency = z.enum(["RUB", "KZT", "USD"]);

export const transactionSchema = z.object({
  id, date: isoDay, description: z.string().trim().min(1).max(200), amount: money.positive(), currency,
  type: z.enum(["expense", "income"]), category: categoryId, accountId: id,
  needsReview: z.boolean().optional(), confidence: z.number().min(0).max(1).optional(), oneOff: z.boolean().optional(),
});

export const accountSchema = z.object({
  id, name: z.string().trim().min(1).max(60), currency, balance: z.number().finite().min(-1e11).max(1e11),
  tone: z.enum(["dark", "violet", "lime"]), mask: z.string().regex(/^\d{4}$/).optional(),
});

export const goalSchema = z.object({
  id, name: z.string().trim().min(1).max(80), target: money.positive(), saved: money, due: isoDay, monthly: money,
});

const templateSchema = z.object({
  name: z.string().trim().min(1).max(60), date: z.number().int().min(0).max(200), description: z.number().int().min(0).max(200),
  amount: z.number().int().min(0).max(200), currency: z.number().int().min(0).max(200).nullable(),
});

export const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("addTx"), tx: transactionSchema }),
  z.object({ type: z.literal("importTx"), txs: z.array(transactionSchema).max(5000), template: templateSchema.optional() }),
  z.object({ type: z.literal("confirmTx"), id }),
  z.object({ type: z.literal("recategorize"), id, category: categoryId }),
  z.object({ type: z.literal("learn"), description: z.string().trim().min(1).max(200), category: categoryId }),
  z.object({ type: z.literal("deleteTx"), id }),
  z.object({ type: z.literal("oneOff"), id, value: z.boolean() }),
  z.object({ type: z.literal("setLimit"), category: categoryId, value: money }),
  z.object({ type: z.literal("addGoal"), goal: goalSchema }),
  z.object({ type: z.literal("topUpGoal"), id, amount: money.positive() }),
  z.object({ type: z.literal("deleteGoal"), id }),
  z.object({ type: z.literal("hideAdvice"), id: z.string().min(1).max(120) }),
  z.object({ type: z.literal("addAccount"), account: accountSchema }),
  z.object({ type: z.literal("deleteAccount"), id }),
]);

export type Action = z.infer<typeof actionSchema>;

/** Короткий случайный id, работает и в браузере, и на сервере */
export function newId(): string {
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
}
