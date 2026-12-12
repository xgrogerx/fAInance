"""Прогноз расходов на конец месяца: Gradient Boosting Regressor.

Идея: в какой-то день месяца мы знаем, сколько человек уже потратил, как он тратил
последнюю неделю и сколько обычно тратил в прошлые месяцы. По этим признакам модель
предсказывает итоговую сумму расходов за месяц.

Для обучения из истории нарезаются «снимки»: состояние пользователя на 5-е, 10-е,
15-е, 20-е и 25-е число каждого месяца и настоящий итог этого месяца.
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_absolute_percentage_error
from sklearn.model_selection import GroupShuffleSplit

from .data import PAYDAYS

CHECK_DAYS = (5, 10, 15, 20, 25)
FEATURES = [
    "day", "days_left", "spent_so_far", "spent_last7", "run_rate",
    "hist_mean", "hist_std", "last_month", "paydays_left", "weekend_days_left", "max_tx_ratio",
]
FEATURE_NAMES_RU = {
    "day": "День месяца",
    "days_left": "Дней до конца месяца",
    "spent_so_far": "Уже потрачено",
    "spent_last7": "Траты за последние 7 дней",
    "run_rate": "Темп трат в этом месяце",
    "hist_mean": "Средние траты прошлых месяцев",
    "hist_std": "Разброс трат прошлых месяцев",
    "last_month": "Траты прошлого месяца",
    "paydays_left": "Оставшиеся дни зарплаты",
    "weekend_days_left": "Оставшиеся выходные",
    "max_tx_ratio": "Крупная разовая покупка",
}


def _user_series(df_user: pd.DataFrame):
    daily = df_user.groupby("date")["amount"].agg(["sum", "max"])
    full = pd.date_range(daily.index.min().to_period("M").start_time, daily.index.max())
    return daily.reindex(full, fill_value=0.0)


def features_at(daily: pd.DataFrame, month: pd.Period, day: int) -> dict | None:
    """Признаки пользователя на указанный день месяца (или None, если истории мало)."""
    totals = daily["sum"].groupby(daily.index.to_period("M")).sum()
    prev = totals[totals.index < month].tail(3)
    if len(prev) < 3:
        return None
    start = month.start_time
    cur = daily.loc[start: start + pd.Timedelta(days=day - 1)]
    dim = month.days_in_month
    left = pd.date_range(start + pd.Timedelta(days=day), month.end_time.normalize())
    spent = float(cur["sum"].sum())
    hist_mean = float(prev.mean())
    return {
        "day": day,
        "days_left": dim - day,
        "spent_so_far": spent,
        "spent_last7": float(cur["sum"].tail(7).sum()),
        "run_rate": spent / day * dim,
        "hist_mean": hist_mean,
        "hist_std": float(prev.std()),
        "last_month": float(prev.iloc[-1]),
        "paydays_left": sum(p > day for p in PAYDAYS),
        "weekend_days_left": int((left.dayofweek >= 5).sum()),
        "max_tx_ratio": float(cur["max"].max()) / max(hist_mean, 1.0),
    }


def build_snapshots(df: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for user, df_user in df.groupby("user_id"):
        daily = _user_series(df_user)
        totals = daily["sum"].groupby(daily.index.to_period("M")).sum()
        for month in totals.index:
            for day in CHECK_DAYS:
                f = features_at(daily, month, day)
                if f is None:
                    continue
                f.update(user_id=user, month=month, target=float(totals[month]))
                rows.append(f)
    return pd.DataFrame(rows)


class SpendingForecaster:
    def __init__(self) -> None:
        self.model = GradientBoostingRegressor(n_estimators=300, learning_rate=0.05, max_depth=3,
                                               subsample=0.8, random_state=0)

    def fit(self, snapshots: pd.DataFrame) -> "SpendingForecaster":
        self.model.fit(snapshots[FEATURES], snapshots["target"])
        return self

    def predict_one(self, features: dict) -> float:
        x = pd.DataFrame([features])[FEATURES]
        # Итог месяца не может быть меньше уже потраченного
        return max(float(self.model.predict(x)[0]), features["spent_so_far"])

    def importances(self) -> list[tuple[str, float]]:
        pairs = zip(FEATURES, self.model.feature_importances_)
        return sorted(((FEATURE_NAMES_RU[f], float(v)) for f, v in pairs), key=lambda p: -p[1])


def evaluate(snapshots: pd.DataFrame) -> pd.DataFrame:
    """Сравнение бустинга с линейной регрессией и «наивным» темпом на отложенных пользователях."""
    split = GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=0)
    tr, te = next(split.split(snapshots, groups=snapshots["user_id"]))
    train, test = snapshots.iloc[tr], snapshots.iloc[te]
    y = test["target"]
    preds = {
        "Наивный темп (потрачено / день × дней в месяце)": test["run_rate"],
        "Линейная регрессия": LinearRegression().fit(train[FEATURES], train["target"]).predict(test[FEATURES]),
        "Gradient Boosting": SpendingForecaster().fit(train).model.predict(test[FEATURES]),
    }
    return pd.DataFrame([
        {"Модель": name, "MAE, ₽": round(mean_absolute_error(y, p)),
         "Ошибка, %": round(100 * mean_absolute_percentage_error(y, p), 1)}
        for name, p in preds.items()
    ])
