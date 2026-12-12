"""Риск превышения бюджета по категории: Random Forest Classifier.

Вопрос модели: «Выйдет ли пользователь за лимит в этой категории к концу месяца?»
Ответ: да/нет и вероятность. Признаки: какая часть лимита уже потрачена,
какая часть месяца прошла, как человек тратил в эту категорию раньше.
"""
from __future__ import annotations

import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, roc_auc_score
from sklearn.model_selection import GroupShuffleSplit

from .data import CATEGORIES

CHECK_DAYS = (5, 10, 15, 20, 25)
CATS = list(CATEGORIES)
BASE_FEATURES = ["day_frac", "spent_ratio", "pace", "hist_ratio", "last_ratio", "tx_count"]
FEATURES = BASE_FEATURES + [f"cat_{c}" for c in CATS]
FEATURE_NAMES_RU = {
    "day_frac": "Прошедшая часть месяца",
    "spent_ratio": "Потраченная часть лимита",
    "pace": "Темп трат относительно лимита",
    "hist_ratio": "Обычные траты относительно лимита",
    "last_ratio": "Прошлый месяц относительно лимита",
    "tx_count": "Число покупок в этом месяце",
}


def _features(spent: float, count: int, day: int, dim: int, limit: float,
              hist_mean: float, last: float, category: str) -> dict:
    day_frac = day / dim
    ratio = spent / limit
    row = {
        "day_frac": day_frac, "spent_ratio": ratio, "pace": ratio / day_frac,
        "hist_ratio": hist_mean / limit, "last_ratio": last / limit, "tx_count": count,
    }
    row.update({f"cat_{c}": int(c == category) for c in CATS})
    return row


def build_snapshots(df: pd.DataFrame, budgets: pd.DataFrame) -> pd.DataFrame:
    monthly = (df.groupby(["user_id", "category", "month"])["amount"].sum()
               .unstack("month", fill_value=0.0))
    months = list(monthly.columns)
    limits = budgets.set_index(["user_id", "category"])["limit"]
    rows = []
    for day in CHECK_DAYS:
        part = df[df["date"].dt.day <= day].groupby(["user_id", "category", "month"])["amount"].agg(["sum", "count"])
        for (user, cat), totals in monthly.iterrows():
            limit = limits.get((user, cat))
            if not limit:
                continue
            for i in range(3, len(months)):
                m = months[i]
                spent, count = part["sum"].get((user, cat, m), 0.0), part["count"].get((user, cat, m), 0)
                f = _features(spent, count, day, m.days_in_month, limit,
                              totals.iloc[i - 3:i].mean(), totals.iloc[i - 1], cat)
                f.update(user_id=user, category=cat, month=m, target=int(totals.iloc[i] > limit))
                rows.append(f)
    return pd.DataFrame(rows)


class OverspendRisk:
    def __init__(self) -> None:
        self.model = RandomForestClassifier(n_estimators=300, max_depth=10, min_samples_leaf=5,
                                            class_weight="balanced", n_jobs=-1, random_state=0)

    def fit(self, snapshots: pd.DataFrame) -> "OverspendRisk":
        self.model.fit(snapshots[FEATURES], snapshots["target"])
        return self

    def predict_one(self, **kwargs) -> float:
        x = pd.DataFrame([_features(**kwargs)])[FEATURES]
        return float(self.model.predict_proba(x)[0, 1])

    def importances(self) -> list[tuple[str, float]]:
        imp = dict(zip(FEATURES, self.model.feature_importances_))
        base = [(FEATURE_NAMES_RU[f], float(imp[f])) for f in BASE_FEATURES]
        base.append(("Категория", float(sum(imp[f"cat_{c}"] for c in CATS))))
        return sorted(base, key=lambda p: -p[1])


def evaluate(snapshots: pd.DataFrame) -> dict:
    split = GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=0)
    tr, te = next(split.split(snapshots, groups=snapshots["user_id"]))
    train, test = snapshots.iloc[tr], snapshots.iloc[te]
    model = OverspendRisk().fit(train).model
    proba = model.predict_proba(test[FEATURES])[:, 1]
    # Простое правило для сравнения: «если темп трат выше лимита, будет превышение»
    rule = (test["pace"] > 1).astype(int)
    return {
        "Random Forest: точность": round(accuracy_score(test["target"], proba > 0.5), 3),
        "Random Forest: ROC AUC": round(roc_auc_score(test["target"], proba), 3),
        "Правило «темп > лимита»: точность": round(accuracy_score(test["target"], rule), 3),
        "Доля месяцев с превышением": round(float(test["target"].mean()), 3),
    }
