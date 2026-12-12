"""Демонстрация ИИ-компонента fAInance от начала до конца.

Запуск:  python demo.py
1. Генерирует историю трат 200 пользователей за 12 месяцев.
2. Обучает модели: наивный Байес, Gradient Boosting, Random Forest.
3. Сравнивает их с простыми подходами на пользователях, которых модели не видели.
4. Берёт одного пользователя на 22-е число месяца и выдаёт ему советы, как на главной сайта.
"""
import warnings

import pandas as pd

from fainance_ai import anomalies, forecast, risk
from fainance_ai.advisor import Context, Goal, advise, rub
from fainance_ai.categorizer import Categorizer
from fainance_ai.data import generate_transactions, make_budgets

warnings.filterwarnings("ignore")
pd.set_option("display.width", 140)
ME, TODAY_DAY = 0, 22


def title(text):
    print(f"\n{'=' * 70}\n{text}\n{'=' * 70}")


# ---------------------------------------------------------------- данные
title("1. Данные")
df = generate_transactions(n_users=200, months=12)
current = df["month"].max()
# Добавим нашему пользователю покупку ноутбука, чтобы показать поиск необычных трат
df = pd.concat([df, pd.DataFrame([{
    "user_id": ME, "date": current.start_time + pd.Timedelta(days=20), "description": "TECHNODOM ALMATY #5531",
    "category": "Техника", "amount": 89990.0, "month": current}])], ignore_index=True)
budgets = make_budgets(df[df["month"] < current])
print(f"Операций: {len(df):,}, пользователей: {df.user_id.nunique()}, месяцев: {df.month.nunique()}".replace(",", " "))
print(df.sample(5, random_state=1)[["date", "description", "category", "amount"]].to_string(index=False))

others, me = df[df["user_id"] != ME], df[df["user_id"] == ME]

# ---------------------------------------------------------------- категории
title("2. Автокатегории: наивный Байес")
cat = Categorizer().fit(others["description"], others["category"])
print(f"Точность на операциях нового пользователя: {cat.accuracy(me['description'], me['category']):.1%}")
for text in ["STARBUCKS ASTANA #771", "yandex go trip", "Пятёрочка у дома", "KOFEINYA NA UGLU"]:
    c, p = cat.predict([text])[0]
    print(f"  {text:<26} -> {c} ({p:.0%})")
print("Пользователь исправил «KOFEINYA NA UGLU» на «Кафе», модель дообучилась:")
cat.learn_correction("KOFEINYA NA UGLU", "Кафе")
c, p = cat.predict(["KOFEINYA NA UGLU #2"])[0]
print(f"  KOFEINYA NA UGLU #2        -> {c} ({p:.0%})")

# ---------------------------------------------------------------- прогноз
title("3. Прогноз расходов на месяц: Gradient Boosting")
snaps = forecast.build_snapshots(others[others["month"] < current])
print(f"Обучающих примеров: {len(snaps)}")
print(forecast.evaluate(snaps).to_string(index=False))
fc = forecast.SpendingForecaster().fit(snaps)
daily = forecast._user_series(me[me["date"] < current.start_time + pd.Timedelta(days=TODAY_DAY)])
feats = forecast.features_at(daily, current, TODAY_DAY)
predicted = fc.predict_one(feats)
print(f"\nНаш пользователь на {TODAY_DAY}-е число: потрачено {rub(feats['spent_so_far'])}, "
      f"прогноз на месяц {rub(predicted)}")
print("Что сильнее всего влияет на прогноз:")
for name, v in fc.importances()[:5]:
    print(f"  {name:<34} {v:.0%}")

# ---------------------------------------------------------------- риск
title("4. Риск превышения бюджета: Random Forest")
rsnaps = risk.build_snapshots(others[others["month"] < current], budgets)
print(f"Обучающих примеров: {len(rsnaps)}")
for k, v in risk.evaluate(rsnaps).items():
    print(f"  {k:<38} {v}")
rf = risk.OverspendRisk().fit(rsnaps)
print("Что сильнее всего влияет на риск:")
for name, v in rf.importances()[:4]:
    print(f"  {name:<38} {v:.0%}")

hist = me[me["month"] < current]
cur = me[(me["month"] == current) & (me["date"].dt.day <= TODAY_DAY)]
hist_month = hist.groupby(["category", "month"])["amount"].sum().unstack(fill_value=0)
categories = {}
for c_name, limit in budgets[budgets.user_id == ME].set_index("category")["limit"].items():
    spent = float(cur.loc[cur.category == c_name, "amount"].sum())
    p = rf.predict_one(spent=spent, count=int((cur.category == c_name).sum()), day=TODAY_DAY,
                       dim=current.days_in_month, limit=limit, hist_mean=hist_month.loc[c_name].tail(3).mean(),
                       last=hist_month.loc[c_name].iloc[-1], category=c_name)
    categories[c_name] = {"spent": spent, "limit": float(limit), "risk": p}
print("\nНаш пользователь:")
for c_name, v in sorted(categories.items(), key=lambda kv: -kv[1]["risk"]):
    print(f"  {c_name:<12} {rub(v['spent']):>10} из {rub(v['limit']):>10}   риск {v['risk']:.0%}")

# ---------------------------------------------------------------- аномалии и подписки
title("5. Необычные траты (z-оценка) и подписки")
found = anomalies.find_anomalies(hist, cur)
print(found.to_string(index=False) if len(found) else "Не найдено")
subs = anomalies.find_subscriptions(hist)
print("\nРегулярные платежи:")
print(subs.to_string(index=False))

# ---------------------------------------------------------------- советы
title("6. Советы пользователю (экспертная система)")
income = round(float(hist.groupby("month")["amount"].sum().mean()) * 1.35, -3)
ctx = Context(
    income=income,
    budget_total=sum(v["limit"] for v in categories.values()),
    spent_total=float(cur["amount"].sum()),
    forecast_total=predicted,
    days_left=current.days_in_month - TODAY_DAY,
    categories=categories,
    anomalies=found.to_dict("records"),
    subscriptions=subs.to_dict("records"),
    goals=[Goal("Отпуск", target=150000, saved=67500, months_left=8, monthly_contribution=9000)],
)
for i, a in enumerate(advise(ctx), 1):
    print(f"\n{i}. [{a.kind} · {a.source}] {a.title}\n   {a.text}")
