/** Чтение и запись данных пользователя в PostgreSQL. */
import type { Prisma } from "./generated/prisma/client";
import type { Action } from "./shared/actions";
import { balanceDelta } from "./shared/reducer";
import type { AppState, CategoryId, Transaction } from "./shared/types";
import { prisma } from "./db";
import { day, toDate, txRow } from "./accounts";

type Tx = Prisma.TransactionClient;

export async function loadState(userId: string): Promise<AppState> {
  const [user, accounts, transactions, budgets, goals, corrections, templates] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId } }),
    prisma.account.findMany({ where: { userId }, orderBy: [{ position: "asc" }, { name: "asc" }] }),
    prisma.transaction.findMany({ where: { userId }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] }),
    prisma.budget.findMany({ where: { userId } }),
    prisma.goal.findMany({ where: { userId }, orderBy: { due: "asc" } }),
    prisma.correction.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    prisma.importTemplate.findMany({ where: { userId } }),
  ]);
  return {
    userName: user.name,
    accounts: accounts.map((a) => ({ id: a.id, name: a.name, mask: a.mask ?? undefined, currency: a.currency, balance: Number(a.balance), tone: a.tone as "dark" | "violet" | "lime" })),
    transactions: transactions.map((t) => ({
      id: t.id, date: day(t.date), description: t.description, amount: Number(t.amount), currency: t.currency, type: t.type,
      category: t.category as CategoryId, accountId: t.accountId, needsReview: t.needsReview, confidence: t.confidence ?? undefined, oneOff: t.oneOff,
    })),
    limits: Object.fromEntries(budgets.map((b) => [b.category, Number(b.limit)])),
    goals: goals.map((g) => ({ id: g.id, name: g.name, target: Number(g.target), saved: Number(g.saved), due: day(g.due), monthly: Number(g.monthly) })),
    corrections: corrections.map((c) => ({ description: c.description, category: c.category as CategoryId })),
    hiddenAdvice: user.hiddenAdvice,
    importTemplates: templates.map((t) => ({ name: t.name, date: t.dateCol, description: t.descriptionCol, amount: t.amountCol, currency: t.currencyCol })),
  };
}

async function ownTx(db: Tx, userId: string, id: string) {
  const t = await db.transaction.findFirst({ where: { id, userId } });
  if (!t) throw new HttpError(404, "Операция не найдена");
  return t;
}

async function adjustBalances(db: Tx, userId: string, txs: Transaction[], sign: 1 | -1) {
  const accounts = await db.account.findMany({ where: { userId, id: { in: [...new Set(txs.map((t) => t.accountId))] } } });
  if (accounts.length !== new Set(txs.map((t) => t.accountId)).size) throw new HttpError(400, "Неизвестный счёт");
  for (const acc of accounts) {
    const delta = txs.filter((t) => t.accountId === acc.id && t.currency === acc.currency).reduce((a, t) => a + balanceDelta(t), 0);
    if (delta) await db.account.update({ where: { id: acc.id }, data: { balance: { increment: sign * delta } } });
  }
}

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Применяет действие к базе. Каждое изменение проверяет, что данные принадлежат пользователю. */
export async function applyAction(userId: string, a: Action) {
  await prisma.$transaction(async (db) => {
    switch (a.type) {
      case "addTx":
        await adjustBalances(db, userId, [a.tx], 1);
        await db.transaction.create({ data: txRow(userId, a.tx) });
        break;
      case "importTx":
        if (a.txs.length) {
          await adjustBalances(db, userId, a.txs, 1);
          await db.transaction.createMany({ data: a.txs.map((t) => txRow(userId, t)) });
        }
        if (a.template) {
          const t = a.template;
          const data = { dateCol: t.date, descriptionCol: t.description, amountCol: t.amount, currencyCol: t.currency };
          await db.importTemplate.upsert({ where: { userId_name: { userId, name: t.name } }, create: { userId, name: t.name, ...data }, update: data });
        }
        break;
      case "confirmTx": {
        const t = await ownTx(db, userId, a.id);
        await db.transaction.update({ where: { id: t.id }, data: { needsReview: false } });
        await db.correction.create({ data: { userId, description: t.description, category: t.category } });
        break;
      }
      case "recategorize": {
        const t = await ownTx(db, userId, a.id);
        await db.transaction.update({ where: { id: t.id }, data: { category: a.category, needsReview: false } });
        await db.correction.create({ data: { userId, description: t.description, category: a.category } });
        break;
      }
      case "learn":
        await db.correction.create({ data: { userId, description: a.description, category: a.category } });
        break;
      case "deleteTx": {
        const t = await ownTx(db, userId, a.id);
        await adjustBalances(db, userId, [{ ...t, amount: Number(t.amount), date: day(t.date), category: t.category as CategoryId, confidence: undefined }], -1);
        await db.transaction.delete({ where: { id: t.id } });
        break;
      }
      case "oneOff":
        await db.transaction.updateMany({ where: { id: a.id, userId }, data: { oneOff: a.value } });
        break;
      case "setLimit":
        await db.budget.upsert({ where: { userId_category: { userId, category: a.category } }, create: { userId, category: a.category, limit: a.value }, update: { limit: a.value } });
        break;
      case "addGoal":
        await db.goal.create({ data: { ...a.goal, userId, due: toDate(a.goal.due) } });
        break;
      case "topUpGoal":
        await db.goal.updateMany({ where: { id: a.id, userId }, data: { saved: { increment: a.amount } } });
        break;
      case "deleteGoal":
        await db.goal.deleteMany({ where: { id: a.id, userId } });
        break;
      case "hideAdvice":
        await db.user.update({ where: { id: userId }, data: { hiddenAdvice: { push: a.id } } });
        break;
      case "addAccount": {
        const position = await db.account.count({ where: { userId } });
        if (position >= 20) throw new HttpError(400, "Слишком много счетов");
        await db.account.create({ data: { ...a.account, mask: a.account.mask ?? null, userId, position } });
        break;
      }
      case "deleteAccount": {
        const used = await db.transaction.count({ where: { userId, accountId: a.id } });
        if (used) throw new HttpError(409, "На счёте есть операции");
        await db.account.deleteMany({ where: { id: a.id, userId } });
        break;
      }
    }
  }, { timeout: 30000 });
}
