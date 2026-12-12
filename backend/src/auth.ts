/**
 * Сессии: в cookie лежит случайный токен, в базе только его SHA-256.
 * requireAuth пропускает запрос дальше, только если пользователь вошёл.
 */
import { createHash, randomBytes } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { prisma } from "./db";

export const SESSION_COOKIE = "fainance_session";
const SESSION_DAYS = 30;
const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function startSession(res: Response, userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000);
  await prisma.session.create({ data: { id: tokenHash(token), userId, expiresAt: expires } });
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", expires,
    secure: process.env.COOKIE_SECURE === "1", // включить при работе по HTTPS
  });
}

export async function endSession(req: Request, res: Response) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) await prisma.session.deleteMany({ where: { id: tokenHash(token) } });
  res.clearCookie(SESSION_COOKIE, { path: "/" });
}

export async function userFromRequest(req: Request) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== "string") return null;
  const session = await prisma.session.findUnique({ where: { id: tokenHash(token) }, include: { user: true } });
  if (!session || session.expiresAt < new Date()) return null;
  return session.user;
}

declare global {
  namespace Express {
    interface Request { userId?: string }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const user = await userFromRequest(req);
  if (!user) return void res.status(401).json({ error: "Нужно войти" });
  req.userId = user.id;
  next();
}
