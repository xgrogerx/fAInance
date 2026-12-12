/** /api/ai: категории, прогноз, риски и необычные траты от Python-моделей */
import { Router } from "express";
import { z } from "zod";
import { callAi } from "../ai";
import { requireAuth } from "../auth";
import { toRub } from "../shared/format";
import { loadState } from "../state";

export const aiRouter = Router();
aiRouter.use(requireAuth);

let infoCache: unknown = null;

/** Как обучены модели и насколько точны (для страницы «Аналитика») */
aiRouter.get("/info", async (_req, res) => {
  infoCache ??= await callAi("/info");
  res.json(infoCache);
});

/** Наивный Байес: категории для списка описаний. Учитывает историю и правки этого пользователя */
aiRouter.post("/categorize", async (req, res) => {
  const { texts } = z.object({ texts: z.array(z.string().trim().min(1).max(200)).min(1).max(5000) }).parse(req.body);
  const s = await loadState(req.userId!);
  const history = s.transactions
    .filter((t) => t.type === "expense" && !t.needsReview)
    .slice(0, 3000)
    .map((t) => ({ description: t.description, category: t.category }));
  res.json(await callAi("/categorize", { texts, history, corrections: s.corrections }));
});

/** Прогноз на месяц, риск по категориям, необычные траты. ?today=YYYY-MM-DD (дата у пользователя) */
aiRouter.get("/insights", async (req, res) => {
  const today = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).catch(new Date().toISOString().slice(0, 10)).parse(req.query.today);
  const s = await loadState(req.userId!);
  const transactions = s.transactions.map((t) => ({
    id: t.id, date: t.date, description: t.description, amount: toRub(t.amount, t.currency),
    category: t.category, type: t.type, oneOff: !!t.oneOff,
  }));
  res.json(await callAi("/insights", { today, transactions, limits: s.limits }));
});

/** Точность категорий: модель учится на всём, кроме выбранного месяца, и угадывает его операции */
aiRouter.get("/accuracy", async (req, res) => {
  const month = z.string().regex(/^\d{4}-\d{2}$/).parse(req.query.month);
  const s = await loadState(req.userId!);
  const expenses = s.transactions.filter((t) => t.type === "expense" && !t.needsReview);
  const test = expenses.filter((t) => t.date.startsWith(month));
  if (!test.length) return void res.json({ accuracy: null, tested: 0 });
  const history = expenses.filter((t) => !t.date.startsWith(month)).slice(0, 3000).map((t) => ({ description: t.description, category: t.category }));
  const corrections = s.corrections.filter((c) => !test.some((t) => t.description === c.description));
  const { results } = await callAi<{ results: { category: string }[] }>("/categorize", { texts: test.map((t) => t.description), history, corrections });
  const hits = results.filter((r, i) => r.category === test[i].category).length;
  res.json({ accuracy: hits / test.length, tested: test.length });
});
