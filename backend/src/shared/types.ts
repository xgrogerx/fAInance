export type Currency = "RUB" | "KZT" | "USD";
export type TxType = "expense" | "income";

export type CategoryId =
  | "groceries" | "cafe" | "transport" | "subscriptions" | "fun"
  | "tech" | "home" | "health" | "income";

export interface Transaction {
  id: string;
  date: string;            // YYYY-MM-DD
  description: string;
  amount: number;          // всегда положительное, в валюте операции
  currency: Currency;
  type: TxType;
  category: CategoryId;
  accountId: string;
  /** Категорию поставил ИИ и пользователь её ещё не подтвердил */
  needsReview?: boolean;
  confidence?: number;     // 0..1, уверенность ИИ
  /** Пользователь отметил трату как разовую: не учитывать в прогнозе */
  oneOff?: boolean;
}

export interface Account {
  id: string;
  name: string;
  mask?: string;
  currency: Currency;
  balance: number;
  tone: "dark" | "violet" | "lime";
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  due: string;             // YYYY-MM-DD
  monthly: number;         // сколько пользователь откладывает в месяц
}

export interface Correction {
  description: string;
  category: CategoryId;
}

export interface AppState {
  userName: string;
  accounts: Account[];
  transactions: Transaction[];
  limits: Partial<Record<CategoryId, number>>;
  goals: Goal[];
  corrections: Correction[];
  hiddenAdvice: string[];
  importTemplates: ImportTemplate[];
}

export interface ImportTemplate {
  name: string;
  date: number;
  description: number;
  amount: number;
  currency: number | null;
}
