"""ИИ для сайта: обучение моделей и ответы на запросы backend.

Модели обучаются один раз на синтетической истории 200 пользователей (data.py)
и сохраняются в models/models.joblib. Сервер (server.py) загружает их при старте.
Суммы приходят уже в рублях, категории в виде id сайта (groceries, cafe, ...).
"""
from __future__ import annotations

import copy
import re
import time
from datetime import date
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from . import anomalies, forecast, risk
from .categorizer import Categorizer
from .data import generate_transactions, make_budgets

MODEL_PATH = Path(__file__).resolve().parent.parent / "models" / "models.joblib"
MODEL_VERSION = 3

# Категории прототипа -> id категорий сайта
TO_SITE = {"Продукты": "groceries", "Кафе": "cafe", "Транспорт": "transport", "Подписки": "subscriptions",
           "Развлечения": "fun", "Техника": "tech"}
TO_PROTO = {v: k for k, v in TO_SITE.items()}
EXPENSE_IDS = ["groceries", "cafe", "transport", "subscriptions", "fun", "tech", "home", "health"]
FIXED = {"home", "subscriptions"}  # аренда и подписки не «разгоняются» в течение месяца

# В синтетике нет жилья и здоровья и мало сетей России и Казахстана: добавим типичные строки выписок
EXTRA_EXAMPLES = {
    "home": ["АРЕНДА КВАРТИРЫ", "ОПЛАТА АРЕНДЫ", "ЖКХ", "КОММУНАЛЬНЫЕ УСЛУГИ", "ALSECO", "ЕРЦ", "МОСЭНЕРГОСБЫТ",
             "ИНТЕРНЕТ BEELINE", "KAZAKHTELECOM", "LEROY MERLIN", "IKEA", "КВАРТПЛАТА", "ЭЛЕКТРОЭНЕРГИЯ"],
    "health": ["АПТЕКА", "EUROPHARMA", "АПТЕКА 36,6", "ГОРЗДРАВ", "INVITRO", "ПОЛИКЛИНИКА", "СТОМАТОЛОГИЯ",
               "OLYMP ЛАБОРАТОРИЯ", "MEDEL", "КЛИНИКА", "АПТЕКА ПЛЮС", "SUNKAR APTEKA", "ВИТАМИНЫ"],
    "groceries": ["ВКУСВИЛЛ", "МАГНИТ", "ЛЕНТА", "АШАН", "ДИКСИ", "METRO C&C", "SAMOKAT", "ЯНДЕКС ЛАВКА",
                  "ANVAR", "SMALL", "ARZAN", "ПРОДУКТЫ", "SUPERMARKET", "GROCERY", "MAGNUM GO"],
    "cafe": ["ВКУСНО И ТОЧКА", "TEREMOK", "ТЕРЕМОК", "COFFEE", "КОФЕЙНЯ", "РЕСТОРАН", "CAFE", "SALAM BRO",
             "DELIVERY CLUB", "YANDEX EDA", "WOLT", "GLOVO", "TOMATO PIZZA"],
    "transport": ["АЗС", "GAZPROMNEFT", "ЛУКОЙЛ", "HELIOS", "SINOOIL", "PARKING", "ПАРКОВКА", "АВТОБУС",
                  "ЭЛЕКТРИЧКА", "РЖД", "AVTOBUS ALMATY", "CITYMOBIL", "TAXI"],
    "tech": ["ELDORADO", "ЭЛЬДОРАДО", "APPLE STORE", "CITILINK", "SAMSUNG", "XIAOMI", "MECHTA", "BELYI VETER"],
    "fun": ["КИНО", "ТЕАТР", "CONCERT", "PLAYSTATION", "AFISHA", "ЯНДЕКС АФИША", "MUZEY", "ПАРК АТТРАКЦИОНОВ"],
    "subscriptions": ["KINOPOISK", "OKKO", "YOUTUBE PREMIUM", "ICLOUD", "CHATGPT", "TELEGRAM PREMIUM", "VK MUSIC"],
}


def _clean(text: str) -> str:
    """Описание без номеров чеков и лишних символов: так правки узнаются точнее."""
    return " ".join(w for w in re.sub(r"[^\w]+", " ", text.lower()).split() if not w.isdigit())


# ---------------------------------------------------------------- обучение

def train(verbose: bool = True) -> dict:
    t0 = time.time()
    say = print if verbose else (lambda *a, **k: None)
    say("Генерирую обучающие данные…")
    df = generate_transactions(n_users=200, months=12)
    budgets = make_budgets(df)

    say("Наивный Байес (категории)…")
    texts = list(df["description"]) + [t for ts in EXTRA_EXAMPLES.values() for t in ts for _ in range(30)]
    labels = [TO_SITE[c] for c in df["category"]] + [c for c, ts in EXTRA_EXAMPLES.items() for _ in ts for _ in range(30)]
    cat = Categorizer()
    cat.vectorizer.n_features = 2**16
    cat.classes_ = EXPENSE_IDS
    # Общие знания «весят» как 3000 операций, поэтому история и правки пользователя заметно сдвигают модель
    weight = np.full(len(texts), 3000 / len(texts))
    cat.model.partial_fit(cat.vectorizer.transform(texts), labels, classes=EXPENSE_IDS, sample_weight=weight)

    say("Gradient Boosting (прогноз)…")
    snaps = forecast.build_snapshots(df)
    metrics = forecast.evaluate(snaps).to_dict("records")
    fc = forecast.SpendingForecaster().fit(snaps)

    say("Random Forest (риск)…")
    rsnaps = risk.build_snapshots(df, budgets)
    risk_metrics = risk.evaluate(rsnaps)
    rf = risk.OverspendRisk().fit(rsnaps)

    f_imp = sorted(zip(forecast.FEATURES, fc.model.feature_importances_), key=lambda p: -p[1])[:5]
    r_raw = dict(zip(risk.FEATURES, rf.model.feature_importances_))
    r_imp = [(f, r_raw[f]) for f in risk.BASE_FEATURES] + [("category", sum(v for k, v in r_raw.items() if k.startswith("cat_")))]
    r_imp = sorted(r_imp, key=lambda p: -p[1])[:5]
    names = ["pace", "linear", "gradient_boosting"]
    bundle = {
        "version": MODEL_VERSION, "trained_at": time.strftime("%Y-%m-%d %H:%M"),
        "categorizer": cat, "forecaster": fc, "risk": rf,
        "info": {
            "forecast": {
                "errorPct": {n: m["Ошибка, %"] for n, m in zip(names, metrics)},
                "maeRub": {n: m["MAE, ₽"] for n, m in zip(names, metrics)},
                "importances": [{"feature": f, "value": round(float(v), 3)} for f, v in f_imp],
            },
            "risk": {
                "accuracy": risk_metrics["Random Forest: точность"],
                "auc": risk_metrics["Random Forest: ROC AUC"],
                "ruleAccuracy": risk_metrics["Правило «темп > лимита»: точность"],
                "importances": [{"feature": f, "value": round(float(v), 3)} for f, v in r_imp],
            },
            "training": {"transactions": int(len(df)), "users": int(df["user_id"].nunique())},
        },
    }
    MODEL_PATH.parent.mkdir(exist_ok=True)
    joblib.dump(bundle, MODEL_PATH, compress=3)
    say(f"Готово за {time.time() - t0:.0f} с, модели сохранены в {MODEL_PATH}")
    return bundle


def load() -> dict:
    if MODEL_PATH.exists():
        bundle = joblib.load(MODEL_PATH)
        if bundle.get("version") == MODEL_VERSION:
            return bundle
    return train()


# ---------------------------------------------------------------- категории

def categorize(bundle: dict, texts: list[str], history: list[dict], corrections: list[dict]) -> list[dict]:
    exact = {_clean(c["description"]): c["category"] for c in corrections}
    cat: Categorizer = bundle["categorizer"]
    model = cat.model
    known = [h for h in history if h["category"] in EXPENSE_IDS] + \
            [dict(c, weight=5) for c in corrections if c["category"] in EXPENSE_IDS]
    if known:
        # Дообучаем копию общей модели на истории пользователя (правки весят в 5 раз больше)
        model = copy.deepcopy(model)
        model.partial_fit(cat.vectorizer.transform([k["description"] for k in known]),
                          [k["category"] for k in known],
                          sample_weight=[k.get("weight", 1) for k in known])
    proba = model.predict_proba(cat.vectorizer.transform(texts))
    out = []
    for text, p in zip(texts, proba):
        key = _clean(text)
        if key in exact:  # пользователь уже исправлял ровно такую операцию
            out.append({"category": exact[key], "confidence": 0.99, "source": "correction"})
            continue
        i = int(p.argmax())
        out.append({"category": str(model.classes_[i]), "confidence": round(float(p[i]), 3), "source": "naive_bayes"})
    return out


# ---------------------------------------------------------------- прогноз, риск, необычные траты

def _pace_projection(spent: float, hist: float, day: int, dim: int) -> float:
    left = dim - day
    pace = spent / max(day, 1)
    if hist <= 0:
        return spent + left * pace
    return spent + left * (0.6 * hist / dim + 0.4 * pace)


def insights(bundle: dict, today: date, transactions: list[dict], limits: dict[str, float]) -> dict:
    month = pd.Period(today, "M")
    day, dim = today.day, month.days_in_month

    tx = pd.DataFrame(transactions, columns=["id", "date", "description", "amount", "category", "type", "oneOff"])
    tx["date"] = pd.to_datetime(tx["date"])
    tx = tx[(tx["type"] == "expense") & (tx["date"] <= pd.Timestamp(today))].copy()
    tx["amount"] = tx["amount"].astype(float)
    tx["oneOff"] = tx["oneOff"].fillna(False).astype(bool)
    tx["month"] = tx["date"].dt.to_period("M")

    hist = tx[tx["month"] < month]
    cur = tx[tx["month"] == month]
    hist_months = sorted(hist["month"].unique())
    prev3 = [month - k for k in (3, 2, 1)]

    # 1. Необычные траты: z-оценка относительно прошлых месяцев
    found = anomalies.find_anomalies(hist.set_index("id"), cur[~cur["oneOff"]].set_index("id"))
    anomaly_list = [{"id": str(i), "z": round(float(r["z"]), 2), "timesUsual": round(float(r["times_usual"]), 1)}
                    for i, r in found.iterrows()]
    unusual = set(found.index) | set(cur.loc[cur["oneOff"], "id"])

    # 2. Прогноз на месяц: Gradient Boosting, если есть 3 месяца истории
    # Аренда и подписки не прогнозируем моделью: они приходят раз в месяц, берём их обычную сумму
    regular = tx[~tx["id"].isin(unusual) & ~tx["category"].isin(FIXED)]
    spent_total = float(cur["amount"].sum())
    one_off = float(cur.loc[cur["id"].isin(unusual), "amount"].sum())
    is_fixed = cur["category"].isin(FIXED) & ~cur["id"].isin(unusual)
    cat_hist = {c: float(np.mean([hist.loc[(hist["category"] == c) & (hist["month"] == m), "amount"].sum() for m in prev3]))
                if hist_months else 0.0 for c in EXPENSE_IDS}
    method = "pace"
    feats = None
    if len(regular):
        # Траты по дням от начала первого месяца до сегодня (дни без трат = 0)
        daily = regular.groupby("date")["amount"].agg(["sum", "max"])
        full = pd.date_range(daily.index.min().to_period("M").start_time, pd.Timestamp(today))
        feats = forecast.features_at(daily.reindex(full, fill_value=0.0), month, day)
        if feats is not None:
            feats = {k: (0.0 if pd.isna(v) else v) for k, v in feats.items()}
    fixed_total = sum(max(float(cur.loc[is_fixed & (cur["category"] == c), "amount"].sum()), cat_hist[c]) for c in FIXED)
    if feats is not None:
        total = bundle["forecaster"].predict_one(feats) + one_off + fixed_total
        method = "gradient_boosting"
    else:
        reg_cur = float(cur.loc[~cur["id"].isin(unusual) & ~is_fixed, "amount"].sum())
        hist_var = sum(v for c, v in cat_hist.items() if c not in FIXED)
        total = _pace_projection(reg_cur, hist_var, day, dim) + one_off + fixed_total
    total = max(total, spent_total)

    # 3. Риск превышения лимита: Random Forest по каждой категории с лимитом
    risks = {}
    for c in EXPENSE_IDS:
        limit = float(limits.get(c) or 0)
        if limit <= 0:
            continue
        c_cur = cur[cur["category"] == c]
        spent = float(c_cur["amount"].sum())
        if spent > limit:
            risks[c] = {"risk": 1.0, "method": "fact"}
        elif c in FIXED:
            proj = max(spent, cat_hist[c])
            risks[c] = {"risk": 0.9 if proj > limit else 0.02, "method": "rule"}
        elif hist_months:
            last = float(hist.loc[(hist["category"] == c) & (hist["month"] == month - 1), "amount"].sum())
            p = bundle["risk"].predict_one(spent=spent, count=int(len(c_cur)), day=day, dim=dim, limit=limit,
                                           hist_mean=cat_hist[c], last=last, category=TO_PROTO.get(c, ""))
            risks[c] = {"risk": round(p, 3), "method": "random_forest"}
        else:
            ratio = _pace_projection(spent, 0, day, dim) / limit
            risks[c] = {"risk": round(float(1 / (1 + np.exp(-(4 + 8 * day / dim) * (ratio - 1)))), 3), "method": "pace"}

    return {
        "forecast": {"total": round(total, 2), "method": method, "historyMonths": len(hist_months)},
        "risks": risks,
        "anomalies": anomaly_list,
    }


def info(bundle: dict) -> dict:
    return {"version": bundle["version"], "trainedAt": bundle["trained_at"], **bundle["info"]}
