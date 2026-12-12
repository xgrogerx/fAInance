import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function create() {
  // Адрес по умолчанию совпадает с docker-compose.yml; свой можно задать в .env
  const url = process.env.DATABASE_URL ?? "postgresql://fainance:fainance@localhost:5432/fainance";
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

/** Один клиент на процесс, чтобы при перезагрузках в dev-режиме не плодить подключения */
export const prisma = globalForPrisma.prisma ?? create();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
