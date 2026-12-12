"""Экспертная система: превращает результаты моделей в понятные советы.

Каждое правило — это функция «ЕСЛИ условие, ТО совет». Правила смотрят на контекст
пользователя (прогноз, риски, необычные траты, подписки, цели) и возвращают советы
с приоритетом. Пользователю показываются самые важные. ИИ только советует:
никакие данные сам не меняет.
"""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class Goal:
    name: str
    target: float
    saved: float
    months_left: int
    monthly_contribution: float


@dataclass
class Context:
    income: float
    budget_total: float
    spent_total: float
    forecast_total: float
    days_left: int
    categories: dict[str, dict]          # категория -> {"spent", "limit", "risk"}
    anomalies: list[dict] = field(default_factory=list)
    subscriptions: list[dict] = field(default_factory=list)
    goals: list[Goal] = field(default_factory=list)


@dataclass
class Advice:
    priority: int        # чем больше, тем выше в списке
    kind: str            # «Риск превышения», «Необычная трата», ...
    title: str
    text: str
    source: str          # какая часть ИИ это посчитала


RULES = []


def rule(fn):
    RULES.append(fn)
    return fn


def rub(x: float) -> str:
    return f"{x:,.0f} ₽".replace(",", " ")


@rule
def overspend_risk(ctx: Context):
    for cat, c in ctx.categories.items():
        if c["spent"] > c["limit"]:
            yield Advice(95, "Лимит превышен", f"«{cat}»: лимит превышен на {rub(c['spent'] - c['limit'])}",
                         f"Потрачено {rub(c['spent'])} при лимите {rub(c['limit'])}. "
                         "Если трата была плановой, можно поднять лимит на этот месяц.", "Экспертная система")
        elif c["risk"] >= 0.6:
            left = max(c["limit"] - c["spent"], 0)
            per_day = left / max(ctx.days_left, 1)
            yield Advice(90 + int(c["risk"] * 10), "Риск превышения",
                         f"«{cat}»: риск выйти за лимит {c['risk']:.0%}",
                         f"Потрачено {rub(c['spent'])} из {rub(c['limit'])}, до конца месяца {ctx.days_left} дн. "
                         f"Чтобы уложиться, тратьте на «{cat}» не больше {rub(per_day)} в день.",
                         "Random Forest")


@rule
def forecast_vs_budget(ctx: Context):
    diff = ctx.forecast_total - ctx.budget_total
    if diff > 0:
        yield Advice(85, "Прогноз", f"Прогноз выше бюджета на {rub(diff)}",
                     f"К концу месяца ожидается {rub(ctx.forecast_total)} при бюджете {rub(ctx.budget_total)}. "
                     "Стоит притормозить в категориях с высоким риском.", "Gradient Boosting")
    else:
        yield Advice(40, "Прогноз", f"Укладываетесь в бюджет, запас {rub(-diff)}",
                     f"К концу месяца ожидается {rub(ctx.forecast_total)} при бюджете {rub(ctx.budget_total)}.",
                     "Gradient Boosting")


@rule
def unusual_spending(ctx: Context):
    for a in ctx.anomalies[:2]:
        yield Advice(70, "Необычная трата", f"{rub(a['amount'])}: {a['description']}",
                     f"Это примерно в {a['times_usual']:.0f} раз больше вашей обычной покупки в категории "
                     f"«{a['category']}». Если трата разовая, её можно не учитывать в прогнозе.", "z-оценка")


@rule
def cafe_share(ctx: Context):
    cafe = ctx.categories.get("Кафе")
    if cafe and ctx.income and cafe["spent"] / ctx.income > 0.15:
        yield Advice(60, "Привычки", f"Кафе съедают {cafe['spent'] / ctx.income:.0%} дохода",
                     f"Рекомендуемая доля до 10–15%. Лимит {rub(ctx.income * 0.12)} в месяц "
                     f"сэкономит около {rub(cafe['spent'] - ctx.income * 0.12)}.", "Экспертная система")


@rule
def subscriptions(ctx: Context):
    if len(ctx.subscriptions) >= 2:
        total = sum(s["amount"] for s in ctx.subscriptions)
        names = ", ".join(s["merchant"].title() for s in ctx.subscriptions)
        yield Advice(50, "Подписки", f"{len(ctx.subscriptions)} подписки на {rub(total)} в месяц",
                     f"Найдены регулярные платежи: {names}. Проверьте, всеми ли вы пользуетесь.",
                     "Экспертная система")


@rule
def goals(ctx: Context):
    for g in ctx.goals:
        need = (g.target - g.saved) / max(g.months_left, 1)
        if need > g.monthly_contribution * 1.05:
            yield Advice(65, "Цель", f"«{g.name}»: откладывайте {rub(need)} в месяц",
                         f"Сейчас вы откладываете {rub(g.monthly_contribution)}, при таком темпе к сроку не успеть. "
                         f"Осталось накопить {rub(g.target - g.saved)} за {g.months_left} мес.", "Экспертная система")
        else:
            yield Advice(30, "Цель", f"«{g.name}»: идёте по плану",
                         f"Накоплено {rub(g.saved)} из {rub(g.target)}.", "Экспертная система")


def advise(ctx: Context, top: int = 5) -> list[Advice]:
    found = [a for r in RULES for a in r(ctx)]
    return sorted(found, key=lambda a: -a.priority)[:top]
