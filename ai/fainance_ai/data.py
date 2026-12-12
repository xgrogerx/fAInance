"""Генерация синтетических транзакций.

Настоящих выписок у нас пока нет, поэтому для обучения и демонстрации
мы генерируем правдоподобную историю трат множества пользователей:
зарплатные дни, выходные, привычки конкретного человека, редкие крупные покупки.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

# Категория -> (магазины, средняя сумма в ₽, разброс, среднее число покупок в день)
CATEGORIES = {
    "Продукты": (["MAGNUM CASH&CARRY", "SMALL", "GALMART", "ПЯТЁРОЧКА", "ПЕРЕКРЁСТОК", "SPAR"], 1800, 0.6, 0.9),
    "Кафе": (["STARBUCKS", "COFFEEDAY", "KFC", "BURGER KING", "DODO PIZZA", "ШОКОЛАДНИЦА"], 900, 0.5, 0.45),
    "Транспорт": (["YANDEX GO", "UBER TRIP", "ONAY", "МЕТРО", "INDRIVE"], 450, 0.5, 0.6),
    "Подписки": (["NETFLIX", "SPOTIFY", "YANDEX PLUS", "APPLE.COM/BILL", "IVI"], 500, 0.3, 0.0),
    "Развлечения": (["KINOPARK", "STEAM", "CINEMA CITY", "БОУЛИНГ", "TICKETON"], 1500, 0.6, 0.15),
    "Техника": (["TECHNODOM", "SULPAK", "МВИДЕО", "DNS", "ALSER"], 6000, 0.7, 0.03),
}
CITIES = ["ALMATY", "ASTANA", "MOSCOW", "SPB", "KAZAN", ""]
PAYDAYS = (5, 20)  # дни зарплаты/аванса


def _noisy_description(rng: np.random.Generator, merchant: str) -> str:
    """Делает описание похожим на строку из банковской выписки."""
    parts = [merchant]
    city = rng.choice(CITIES)
    if city:
        parts.append(city)
    if rng.random() < 0.4:
        parts.append(f"#{rng.integers(100, 9999)}")
    text = " ".join(parts)
    return text if rng.random() < 0.8 else text.lower()


def generate_transactions(n_users: int = 200, months: int = 12, seed: int = 42,
                          start: str = "2025-11-01") -> pd.DataFrame:
    """Возвращает таблицу user_id, date, description, category, amount."""
    rng = np.random.default_rng(seed)
    days = pd.date_range(start, pd.Timestamp(start) + pd.DateOffset(months=months) - pd.Timedelta(days=1))
    rows = []
    for user in range(n_users):
        # Привычки пользователя: насколько он тратит больше/меньше среднего по каждой категории
        habit = {c: rng.lognormal(0, 0.35) for c in CATEGORIES}
        wealth = rng.lognormal(0, 0.3)
        subs = rng.choice(CATEGORIES["Подписки"][0], size=rng.integers(1, 4), replace=False)
        sub_day = {s: int(rng.integers(1, 28)) for s in subs}
        sub_price = {s: round(float(rng.uniform(300, 1200)), -1) for s in subs}

        for day in days:
            after_payday = any(0 <= day.day - p <= 3 for p in PAYDAYS)
            weekend = day.dayofweek >= 5
            december = day.month == 12
            for cat, (merchants, mean, spread, per_day) in CATEGORIES.items():
                if cat == "Подписки":
                    continue
                rate = per_day * habit[cat]
                if weekend and cat in ("Кафе", "Развлечения"):
                    rate *= 1.8
                if after_payday:
                    rate *= 1.4
                if december and cat in ("Развлечения", "Техника"):
                    rate *= 2.0
                for _ in range(rng.poisson(rate)):
                    amount = mean * wealth * habit[cat] * rng.lognormal(0, spread)
                    merchant = rng.choice(merchants)
                    rows.append((user, day, _noisy_description(rng, merchant), cat, round(amount, -1)))
            # Ежемесячные подписки
            for s in subs:
                if day.day == sub_day[s]:
                    rows.append((user, day, _noisy_description(rng, s), "Подписки", sub_price[s]))
        # Пара крупных необычных покупок за год (то, что должен найти поиск аномалий)
        for _ in range(rng.integers(0, 3)):
            day = days[rng.integers(0, len(days))]
            cat = rng.choice(["Техника", "Развлечения"])
            merchant = rng.choice(CATEGORIES[cat][0])
            rows.append((user, day, _noisy_description(rng, merchant), cat,
                         round(CATEGORIES[cat][1] * wealth * rng.uniform(4, 8), -1)))

    df = pd.DataFrame(rows, columns=["user_id", "date", "description", "category", "amount"])
    df["month"] = df["date"].dt.to_period("M")
    return df.sort_values(["user_id", "date"]).reset_index(drop=True)


def make_budgets(df: pd.DataFrame, seed: int = 7) -> pd.DataFrame:
    """Лимиты по категориям: примерно средние траты пользователя, иногда чуть строже."""
    rng = np.random.default_rng(seed)
    monthly = df.groupby(["user_id", "month", "category"])["amount"].sum().reset_index()
    avg = monthly.groupby(["user_id", "category"])["amount"].mean().reset_index(name="avg")
    avg["limit"] = (avg["avg"] * rng.uniform(0.9, 1.25, len(avg))).round(-2)
    return avg[["user_id", "category", "limit"]]
