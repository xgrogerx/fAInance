/** Всё состояние пользователя одним запросом и действия, которыми пользуется сайт */
import { Router } from "express";
import { requireAuth } from "../auth";
import { actionSchema } from "../shared/actions";
import { applyAction, loadState } from "../state";

export const stateRouter = Router();
stateRouter.use(requireAuth);

stateRouter.get("/state", async (req, res) => {
  res.json(await loadState(req.userId!));
});

stateRouter.post("/actions", async (req, res) => {
  await applyAction(req.userId!, actionSchema.parse(req.body));
  res.json({ ok: true });
});
