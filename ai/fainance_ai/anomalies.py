"""Поиск необычных трат по z-оценке.

Для каждой категории пользователя берём его обычные суммы покупок (в логарифме,
потому что суммы распределены несимметрично) и смотрим, на сколько стандартных
отклонений новая покупка выше обычной. Больше порога — необычная трата.
Вместо среднего и стандартного отклонения берём медиану и MAD: они устойчивы
к прошлым крупным покупкам, которые иначе «размывали» бы норму.
"""
from __future__ import annotations

import numpy as np
import pandas as pd


def find_anomalies(history: pd.DataFrame, recent: pd.DataFrame, z_threshold: float = 2.5,
                   min_history: int = 5) -> pd.DataFrame:
    """history: прошлые операции пользователя, recent: новые операции для проверки."""
    logs = history.assign(log=np.log1p(history["amount"])).groupby("category")["log"]
    stats = pd.DataFrame({
        "mean": logs.median(),
        "std": logs.apply(lambda x: 1.4826 * np.median(np.abs(x - np.median(x)))),
        "count": logs.size(),
    })
    out = recent.join(stats, on="category")
    out = out[(out["count"] >= min_history) & (out["std"] > 0)]
    out = out.assign(z=(np.log1p(out["amount"]) - out["mean"]) / out["std"],
                     times_usual=out["amount"] / np.expm1(out["mean"]))
    return out[out["z"] > z_threshold].sort_values("z", ascending=False)[
        ["date", "description", "category", "amount", "z", "times_usual"]]


def find_subscriptions(history: pd.DataFrame, min_months: int = 3) -> pd.DataFrame:
    """Регулярные платежи: один и тот же магазин раз в месяц примерно на одну сумму."""
    h = history.assign(merchant=history["description"].str.upper().str.split().str[0])
    g = h.groupby("merchant").agg(months=("month", "nunique"), n=("amount", "size"),
                                  amount=("amount", "median"), cv=("amount", lambda a: a.std() / a.mean()))
    subs = g[(g["months"] >= min_months) & (g["n"] <= g["months"] * 1.2) & (g["cv"].fillna(0) < 0.1)]
    return subs.reset_index()[["merchant", "amount", "months"]]
