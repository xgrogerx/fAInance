/** Как действие меняет состояние на экране. Сервер делает то же самое в базе (backend/src/state.ts). */
import type { Action } from "./actions";
import type { AppState, Transaction } from "./types";

export const byDateDesc = (a: Transaction, b: Transaction) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

/** Как операция меняет баланс счёта (только если валюта операции совпадает с валютой счёта) */
export function balanceDelta(t: Pick<Transaction, "amount" | "type">) {
  return t.type === "income" ? t.amount : -t.amount;
}

function withBalances(s: AppState, txs: Transaction[], sign: 1 | -1): AppState["accounts"] {
  return s.accounts.map((acc) => {
    const delta = txs.filter((t) => t.accountId === acc.id && t.currency === acc.currency).reduce((a, t) => a + balanceDelta(t), 0);
    return delta ? { ...acc, balance: Math.round((acc.balance + sign * delta) * 100) / 100 } : acc;
  });
}

export function reduce(s: AppState, a: Action): AppState {
  switch (a.type) {
    case "addTx": return { ...s, transactions: [a.tx, ...s.transactions].sort(byDateDesc), accounts: withBalances(s, [a.tx], 1) };
    case "importTx": return {
      ...s,
      transactions: [...a.txs, ...s.transactions].sort(byDateDesc),
      accounts: withBalances(s, a.txs, 1),
      importTemplates: a.template ? [...s.importTemplates.filter((t) => t.name !== a.template!.name), a.template] : s.importTemplates,
    };
    case "confirmTx": {
      const tx = s.transactions.find((t) => t.id === a.id);
      return {
        ...s,
        transactions: s.transactions.map((t) => (t.id === a.id ? { ...t, needsReview: false } : t)),
        corrections: tx ? [...s.corrections, { description: tx.description, category: tx.category }] : s.corrections,
      };
    }
    case "recategorize": {
      const tx = s.transactions.find((t) => t.id === a.id);
      return {
        ...s,
        transactions: s.transactions.map((t) => (t.id === a.id ? { ...t, category: a.category, needsReview: false } : t)),
        corrections: tx ? [...s.corrections, { description: tx.description, category: a.category }] : s.corrections,
      };
    }
    case "learn": return { ...s, corrections: [...s.corrections, { description: a.description, category: a.category }] };
    case "deleteTx": {
      const tx = s.transactions.filter((t) => t.id === a.id);
      return { ...s, transactions: s.transactions.filter((t) => t.id !== a.id), accounts: withBalances(s, tx, -1) };
    }
    case "oneOff": return { ...s, transactions: s.transactions.map((t) => (t.id === a.id ? { ...t, oneOff: a.value } : t)) };
    case "setLimit": return { ...s, limits: { ...s.limits, [a.category]: a.value } };
    case "addGoal": return { ...s, goals: [...s.goals, a.goal] };
    case "topUpGoal": return { ...s, goals: s.goals.map((g) => (g.id === a.id ? { ...g, saved: g.saved + a.amount } : g)) };
    case "deleteGoal": return { ...s, goals: s.goals.filter((g) => g.id !== a.id) };
    case "hideAdvice": return { ...s, hiddenAdvice: [...s.hiddenAdvice, a.id] };
    case "addAccount": return { ...s, accounts: [...s.accounts, a.account] };
    case "deleteAccount": return { ...s, accounts: s.accounts.filter((x) => x.id !== a.id) };
  }
}
