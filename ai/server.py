"""HTTP-сервис ИИ fAInance. Его вызывает только backend (Express), браузер сюда не ходит.

Запуск:   uvicorn server:app --port 8000
Документация запросов: http://localhost:8000/docs
"""
from __future__ import annotations

import warnings
from contextlib import asynccontextmanager
from datetime import date
from typing import Literal

from fastapi import FastAPI
from pydantic import BaseModel, Field

from fainance_ai import service

warnings.filterwarnings("ignore")
MODELS: dict = {}


@asynccontextmanager
async def lifespan(_app: FastAPI):
    MODELS.update(service.load())  # первый запуск обучает модели (около минуты), дальше читает файл
    yield


app = FastAPI(title="fAInance AI", version="1.0", lifespan=lifespan)

Category = Literal["groceries", "cafe", "transport", "subscriptions", "fun", "tech", "home", "health", "income"]


class Labeled(BaseModel):
    description: str = Field(max_length=200)
    category: Category


class CategorizeIn(BaseModel):
    texts: list[str] = Field(max_length=5000)
    history: list[Labeled] = Field(default=[], max_length=20000)
    corrections: list[Labeled] = Field(default=[], max_length=5000)


class Tx(BaseModel):
    id: str
    date: date
    description: str
    amount: float = Field(ge=0)  # уже в рублях
    category: Category
    type: Literal["expense", "income"]
    oneOff: bool = False


class InsightsIn(BaseModel):
    today: date
    transactions: list[Tx] = Field(max_length=50000)
    limits: dict[str, float] = {}


@app.get("/health")
def health():
    return {"ok": True, "models": bool(MODELS), "trainedAt": MODELS.get("trained_at")}


@app.get("/info")
def model_info():
    """Качество моделей на проверке и важные признаки: их показывает страница «Аналитика»."""
    return service.info(MODELS)


@app.post("/categorize")
def categorize(body: CategorizeIn):
    """Наивный Байес: категория для каждого описания операции."""
    if not body.texts:
        return {"results": []}
    return {"results": service.categorize(MODELS, [t[:200] for t in body.texts],
                                          [h.model_dump() for h in body.history],
                                          [c.model_dump() for c in body.corrections])}


@app.post("/insights")
def insights(body: InsightsIn):
    """Прогноз на месяц (Gradient Boosting), риск по категориям (Random Forest), необычные траты (z-оценка)."""
    return service.insights(MODELS, body.today, [t.model_dump() for t in body.transactions], body.limits)
