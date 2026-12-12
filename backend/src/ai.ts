/**
 * Связь с Python-сервисом ИИ (папка ai). Браузер к нему не обращается: только этот сервер.
 * Если сервис выключен, отвечаем 503, и сайт временно считает упрощённо сам.
 */
import { HttpError } from "./state";

const AI_URL = process.env.AI_URL ?? "http://localhost:8000";

export async function callAi<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${AI_URL}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new HttpError(503, "Сервис ИИ недоступен");
  }
  if (!res.ok) throw new HttpError(502, `Сервис ИИ ответил ошибкой ${res.status}`);
  return (await res.json()) as T;
}
