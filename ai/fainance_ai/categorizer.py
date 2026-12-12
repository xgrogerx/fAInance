"""Автокатегоризация операций: наивный Байес по тексту описания.

Описание вида «STARBUCKS ALMATY #4821» разбивается на кусочки по 2–4 символа
(так модель узнаёт магазин даже с опечатками и мусором), затем
MultinomialNB считает вероятность каждой категории.
Модель умеет дообучаться на правках пользователя (partial_fit).
"""
from __future__ import annotations

import numpy as np
from sklearn.feature_extraction.text import HashingVectorizer
from sklearn.naive_bayes import MultinomialNB


class Categorizer:
    def __init__(self) -> None:
        # HashingVectorizer не требует словаря, поэтому новые магазины не ломают модель
        self.vectorizer = HashingVectorizer(analyzer="char_wb", ngram_range=(2, 4),
                                            n_features=2**18, alternate_sign=False, lowercase=True)
        self.model = MultinomialNB(alpha=0.05)
        self.classes_: list[str] = []

    def fit(self, descriptions, categories) -> "Categorizer":
        self.classes_ = sorted(set(categories))
        X = self.vectorizer.transform(descriptions)
        self.model.partial_fit(X, categories, classes=self.classes_)
        return self

    def predict(self, descriptions) -> list[tuple[str, float]]:
        """Возвращает (категория, уверенность) для каждого описания."""
        proba = self.model.predict_proba(self.vectorizer.transform(descriptions))
        idx = proba.argmax(axis=1)
        return [(self.model.classes_[i], float(proba[k, i])) for k, i in enumerate(idx)]

    def learn_correction(self, description: str, category: str, weight: int = 5) -> None:
        """Пользователь нажал «Другая» и выбрал правильную категорию: дообучаемся."""
        X = self.vectorizer.transform([description] * weight)
        self.model.partial_fit(X, [category] * weight)

    def accuracy(self, descriptions, categories) -> float:
        pred = [c for c, _ in self.predict(descriptions)]
        return float(np.mean(np.array(pred) == np.array(categories)))
