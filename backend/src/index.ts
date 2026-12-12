/**
 * Backend fAInance на Express.
 * Сайт (Next.js) отправляет сюда все запросы /api/..., сервер проверяет вход и работает с PostgreSQL.
 */
import "dotenv/config";
import cookieParser from "cookie-parser";
import express, { type ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { callAi } from "./ai";
import { prisma } from "./db";
import { aiRouter } from "./routes/ai";
import { authRouter } from "./routes/auth";
import { restRouter } from "./routes/rest";
import { stateRouter } from "./routes/state";
import { HttpError } from "./state";

const app = express();
app.disable("x-powered-by");
// На сервере перед backend стоит Caddy: доверяем его заголовкам, чтобы видеть настоящий IP пользователя
if (process.env.TRUST_PROXY === "1") app.set("trust proxy", 1);
app.use(express.json({ limit: "5mb" })); // импорт CSV может прислать тысячи операций
app.use(cookieParser());

// Журнал запросов в консоли: видно, что приходит от сайта
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - start} мс)`));
  next();
});

app.get("/api/health", async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  const ai = await callAi<{ ok: boolean }>("/health").then(() => "connected", () => "unavailable");
  res.json({ ok: true, db: "connected", ai });
});

app.use("/api/auth", authRouter);
app.use("/api/ai", aiRouter);
app.use("/api", stateRouter);
app.use("/api", restRouter);

app.use("/api", (_req, res) => void res.status(404).json({ error: "Нет такого адреса" }));

const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message });
  if (err instanceof ZodError) return void res.status(400).json({ error: "Неверные данные", issues: err.issues });
  if (err?.type === "entity.parse.failed") return void res.status(400).json({ error: "Тело запроса не JSON" });
  if (err?.type === "entity.too.large") return void res.status(413).json({ error: "Слишком большой запрос" });
  console.error(err);
  res.status(500).json({ error: "Ошибка сервера" });
};
app.use(onError);

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`fAInance backend: http://localhost:${port}/api/health`));
