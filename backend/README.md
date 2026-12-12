# fAInance: backend на Express

Сервер на **Express 5 + TypeScript**. Отвечает за вход, сессии, всю работу с PostgreSQL (через Prisma) и за общение с сервисом ИИ на Python. Сайт из папки `site` сам с базой и ИИ не работает: все запросы `/api/...` идут сюда.

```
браузер ──► site (Next.js, :3000) ──/api/...──► backend (Express, :4000) ──► PostgreSQL (:5432)
                                                        └──────────────► ИИ (Python, :8000)
```

## Запуск

Нужны Node.js 20+ и PostgreSQL 16 (Docker Desktop: `docker compose up -d` в этой папке, или обычная установка PostgreSQL, см. README сайта).

```bash
copy .env.example .env      # в macOS/Linux: cp .env.example .env
npm install                 # заодно создаёт клиент Prisma
npm run db:migrate          # создаёт таблицы
npm run dev                 # сервер на http://localhost:4000
```

Проверка: откройте http://localhost:4000/api/health, должно быть `{"ok":true,"db":"connected","ai":"connected"}`.
Если `"ai":"unavailable"`, сервис ИИ не запущен (см. `../ai/README.md`): сайт работает, но считает упрощённо.
Потом в отдельном терминале запустите сайт (`cd ../site`, `npm install`, `npm run dev`).

Демо-аккаунта больше нет: зарегистрируйтесь на сайте и импортируйте пример выписки `../examples/vypiska-primer.csv`.

Настройки через переменные окружения: `DATABASE_URL`, `AI_URL` (по умолчанию http://localhost:8000), `PORT`, `COOKIE_SECURE=1` (cookie только по HTTPS), `TRUST_PROXY=1` (сервер за Caddy/nginx).

Таблицы глазами: `npm run db:studio`.

## Файлы

| Файл | Что делает |
|---|---|
| `src/index.ts` | создаёт приложение Express: JSON, cookie, журнал запросов, маршруты, обработчик ошибок |
| `src/auth.ts` | сессии в cookie и middleware `requireAuth` (пускает дальше только вошедших) |
| `src/routes/auth.ts` | регистрация, вход, выход, «кто я», ограничение попыток входа |
| `src/routes/ai.ts` | `/api/ai/*`: передаёт данные пользователя в сервис ИИ и возвращает ответ |
| `src/ai.ts` | вызов сервиса ИИ по HTTP с таймаутом |
| `src/routes/state.ts` | `GET /api/state` и `POST /api/actions`, ими пользуется сайт |
| `src/routes/rest.ts` | REST-адреса для счетов, операций, бюджетов и целей |
| `src/state.ts` | чтение и изменение данных в базе, каждое изменение только в данных своего пользователя |
| `src/password.ts` | хэширование паролей (scrypt) |
| `src/accounts.ts` | стартовые счета нового пользователя |
| `src/shared/` | схемы проверки (zod), reducer и типы. Это копия `site/src/lib`, при изменении правьте оба места |
| `prisma/` | схема таблиц и миграции |
| `Dockerfile` | образ для сервера (см. `../DEPLOY.md`) |

## Адреса API

Все, кроме `/api/health` и `/api/auth/*`, требуют входа (cookie `fainance_session`), иначе ответ `401`.

| Метод | Адрес | Что делает |
|---|---|---|
| GET | `/api/health` | сервер и база живы |
| POST | `/api/auth/register` | регистрация `{name, email, password, lang}` |
| POST | `/api/auth/login` | вход `{email, password}` |
| POST | `/api/auth/logout` | выход |
| GET | `/api/auth/me` | кто вошёл |
| GET | `/api/accounts` | счета с балансами |
| GET | `/api/transactions?month=2026-11&category=cafe&type=expense` | операции, фильтры по желанию |
| POST | `/api/transactions` | добавить операцию `{description, amount, currency, type, category, accountId, date?}` |
| PATCH | `/api/transactions/:id` | `{category}` сменить категорию, `{confirmed: true}` подтвердить, `{oneOff}` разовая |
| DELETE | `/api/transactions/:id` | удалить, баланс счёта пересчитается |
| GET | `/api/budgets` | лимиты по категориям |
| PUT | `/api/budgets/:category` | задать лимит `{limit}` |
| GET | `/api/goals` | цели |
| POST | `/api/goals` | новая цель `{name, target, due, monthly}` |
| POST | `/api/goals/:id/top-up` | пополнить `{amount}` |
| DELETE | `/api/goals/:id` | удалить цель |
| GET | `/api/state` | всё состояние разом (для сайта) |
| POST | `/api/actions` | одно действие, например `{type:"setLimit", category:"cafe", value:8000}` |
| GET | `/api/ai/insights?today=2026-12-03` | прогноз (Gradient Boosting), риски (Random Forest), необычные траты |
| POST | `/api/ai/categorize` | категории для описаний `{texts: ["STARBUCKS"]}` (наивный Байес) |
| GET | `/api/ai/accuracy?month=2026-11` | точность категорий на ваших подтверждённых операциях |
| GET | `/api/ai/info` | качество моделей и важные признаки |

Ошибки приходят как `{"error": "текст"}`: `400` неверные данные, `401` нужно войти, `404` нет такой записи (в том числе чужой), `409` email занят, `429` слишком много попыток входа, `503` сервис ИИ не запущен.

## Postman

Импортируйте `fainance.postman_collection.json` (Import → файл). Сначала выполните «Регистрация» (или «Вход по паролю»), Postman запомнит cookie. Запросы «Счета», «Добавить операцию» и «Новая цель» сами сохраняют id для следующих запросов.

## Как показать преподавателю

1. Три терминала: `ai` (uvicorn), `backend` и `site`. В терминале backend видно каждый запрос: `POST /api/actions → 200 (12 мс)`.
2. Открыть http://localhost:4000/api/health: сервер отвечает и база подключена.
3. В Postman: «Регистрация», «Счета», «Добавить операцию», «ИИ: категории». Обновить сайт, операция появилась. Потом «Удалить операцию».
4. Показать защиту: «Выход», затем «Счета» → `401 Нужно войти`. Удалить чужую или несуществующую операцию → `404`.
5. Открыть `src/index.ts` и `src/routes/rest.ts`: middleware (`express.json`, `cookieParser`, `requireAuth`), маршруты `Router()`, общий обработчик ошибок.
