/**
 * Отдельные REST-адреса (их удобно показывать в Postman).
 * Каждый адрес превращается в то же действие, что отправляет сайт, поэтому логика одна.
 */
import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth";
import { categoryId, goalSchema, newId, transactionSchema } from "../shared/actions";
import { applyAction, loadState } from "../state";

export const restRouter = Router();
restRouter.use(requireAuth);

const today = () => new Date().toISOString().slice(0, 10);

restRouter.get("/accounts", async (req, res) => {
  res.json((await loadState(req.userId!)).accounts);
});

/** Операции; можно фильтровать: ?month=2026-11&category=cafe&type=expense */
restRouter.get("/transactions", async (req, res) => {
  const { month, category, type } = req.query;
  let txs = (await loadState(req.userId!)).transactions;
  if (typeof month === "string") txs = txs.filter((t) => t.date.startsWith(month));
  if (typeof category === "string") txs = txs.filter((t) => t.category === category);
  if (typeof type === "string") txs = txs.filter((t) => t.type === type);
  res.json(txs);
});

restRouter.post("/transactions", async (req, res) => {
  const tx = transactionSchema.parse({ id: newId(), date: today(), ...req.body });
  await applyAction(req.userId!, { type: "addTx", tx });
  res.status(201).json(tx);
});

const patchSchema = z.object({ category: categoryId.optional(), confirmed: z.literal(true).optional(), oneOff: z.boolean().optional() });

restRouter.patch("/transactions/:id", async (req, res) => {
  const id = req.params.id;
  const p = patchSchema.parse(req.body);
  if (p.category) await applyAction(req.userId!, { type: "recategorize", id, category: p.category });
  if (p.confirmed) await applyAction(req.userId!, { type: "confirmTx", id });
  if (p.oneOff !== undefined) await applyAction(req.userId!, { type: "oneOff", id, value: p.oneOff });
  res.json((await loadState(req.userId!)).transactions.find((t) => t.id === id));
});

restRouter.delete("/transactions/:id", async (req, res) => {
  await applyAction(req.userId!, { type: "deleteTx", id: req.params.id });
  res.status(204).end();
});

restRouter.get("/budgets", async (req, res) => {
  res.json((await loadState(req.userId!)).limits);
});

restRouter.put("/budgets/:category", async (req, res) => {
  const category = categoryId.parse(req.params.category);
  const { limit } = z.object({ limit: z.number().finite().nonnegative().max(1e11) }).parse(req.body);
  await applyAction(req.userId!, { type: "setLimit", category, value: limit });
  res.json({ category, limit });
});

restRouter.get("/goals", async (req, res) => {
  res.json((await loadState(req.userId!)).goals);
});

restRouter.post("/goals", async (req, res) => {
  const goal = goalSchema.parse({ id: newId(), saved: 0, ...req.body });
  await applyAction(req.userId!, { type: "addGoal", goal });
  res.status(201).json(goal);
});

restRouter.post("/goals/:id/top-up", async (req, res) => {
  const { amount } = z.object({ amount: z.number().finite().positive().max(1e11) }).parse(req.body);
  await applyAction(req.userId!, { type: "topUpGoal", id: req.params.id, amount });
  res.json((await loadState(req.userId!)).goals.find((g) => g.id === req.params.id));
});

restRouter.delete("/goals/:id", async (req, res) => {
  await applyAction(req.userId!, { type: "deleteGoal", id: req.params.id });
  res.status(204).end();
});
