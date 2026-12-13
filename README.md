# fAInance

A personal finance web application with built-in AI. It keeps track of accounts, expenses, income, budgets and savings goals, sorts transactions into categories automatically, forecasts spending to the end of the month and gives short practical advice. The interface works in Russian, English and Kazakh, in a light and a dark theme.

- **Live demo (frontend on Vercel):** https://fainance-xgrogerx.vercel.app
- **Source code:** https://github.com/xgrogerx/fAInance

![Home page](site/screenshots/home.png)

## Purpose

Banking apps show a long list of operations but rarely answer the questions people actually have: will I stay within my budget, which category is growing, how much should I save for a goal. fAInance turns the same data into a few clear answers on one screen. It was built as the final project for the course "Introduction to Web Design".

## Features

- Accounts in RUB, KZT and USD with a total balance
- Transactions grouped by day with search and filters (type, account, category, period)
- Import of bank statements from CSV with column mapping and a preview
- Automatic categories (naive Bayes) that learn from the user's corrections
- Spending forecast to the end of the month and overspending risk for each category
- Budget limits, savings goals with progress and AI tips
- Analytics: weekly and monthly chart, spending calendar, comparison with last month, AI report, unusual expenses
- Three interface languages, light and dark themes, keyboard-accessible controls
- Responsive layout tested at 360, 768 and 1280 px

## Technologies

| Part | Folder | Stack |
|---|---|---|
| Website (frontend) | `site/` | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, CSS custom properties |
| Backend | `backend/` | Node.js, Express 5, Prisma, PostgreSQL, Zod |
| AI service | `ai/` | Python, scikit-learn (naive Bayes, Gradient Boosting, Random Forest), FastAPI |
| Deployment | root | Docker Compose, Caddy |

## Run locally

Frontend only (demo mode with sample data, no server needed):

```bash
cd site
npm install
NEXT_PUBLIC_DEMO=1 npm run dev      # Windows PowerShell: $env:NEXT_PUBLIC_DEMO=1; npm run dev
```

Open http://localhost:3000 and sign in with any email and password. The sample data and your changes are kept in the browser.

Full application (website, backend, database and AI) with Docker:

```bash
cp .env.example .env
docker compose up -d --build
```

Then open http://localhost. See [DEPLOY.md](DEPLOY.md) for a server setup, and the README files in `site/`, `backend/` and `ai/` for running each part separately.

## Build

```bash
cd site
npm run build
```

## Deployment on Vercel

The `site/` folder is deployed to Vercel with **Root Directory = `site`**. When Vercel builds the site without a `BACKEND_URL` variable, it switches to demo mode automatically (see `site/src/lib/demo.ts`). To connect a real backend, set `BACKEND_URL` to its public address in the Vercel project settings.

## Author

Drachyov Ilya (GitHub: xgrogerx), North Kazakhstan University, International Campus, 2026.
