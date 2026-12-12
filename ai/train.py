"""Переобучить модели и сохранить в models/models.joblib.   Запуск: python train.py"""
import warnings

from fainance_ai import service

warnings.filterwarnings("ignore")
service.train()
