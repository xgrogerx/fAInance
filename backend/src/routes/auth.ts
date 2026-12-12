/** /api/auth: регистрация, вход, выход, текущий пользователь */
import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { createStarterAccounts } from "../accounts";
import { endSession, startSession, userFromRequest } from "../auth";
import { prisma } from "../db";
import { hashPassword, verifyPassword } from "../password";
import { newId } from "../shared/actions";

export const authRouter = Router();

/** Не больше 10 попыток входа или регистрации за 15 минут с одного адреса: защита от подбора паролей */
const attempts = new Map<string, { count: number; until: number }>();
const limitAttempts: RequestHandler = (req, res, next) => {
  const key = req.ip ?? "unknown";
  const now = Date.now();
  const a = attempts.get(key);
  if (!a || a.until < now) attempts.set(key, { count: 1, until: now + 15 * 60_000 });
  else if (++a.count > 10) return void res.status(429).json({ error: "Слишком много попыток, попробуйте через 15 минут" });
  if (attempts.size > 10_000) for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
  next();
};

const registerSchema = z.object({
  name: z.string().trim().min(1, "Введите имя").max(60),
  email: z.string().trim().toLowerCase().email("Неверный email"),
  password: z.string().min(8, "Пароль не короче 8 символов").max(200),
  lang: z.enum(["ru", "en", "kk"]).default("ru"),
});

authRouter.post("/register", limitAttempts, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0].message, field: parsed.error.issues[0].path[0] });
  const { name, email, password, lang } = parsed.data;
  if (await prisma.user.findUnique({ where: { email } })) return void res.status(409).json({ error: "Такой email уже зарегистрирован" });
  const id = newId();
  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (db) => {
    await db.user.create({ data: { id, email, name, passwordHash } });
    await createStarterAccounts(db, id, lang);
  });
  await startSession(res, id);
  res.status(201).json({ ok: true });
});

const loginSchema = z.object({ email: z.string().trim().toLowerCase().max(200), password: z.string().max(200) });

authRouter.post("/login", limitAttempts, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await verifyPassword(password, user.passwordHash))) return void res.status(401).json({ error: "Неверный email или пароль" });
  await startSession(res, user.id);
  res.json({ ok: true });
});

authRouter.post("/logout", async (req, res) => {
  await endSession(req, res);
  res.json({ ok: true });
});

authRouter.get("/me", async (req, res) => {
  const user = await userFromRequest(req);
  if (!user) return void res.status(401).json({ error: "Нужно войти" });
  res.json({ id: user.id, name: user.name, email: user.email });
});
