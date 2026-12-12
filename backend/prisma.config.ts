import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Если .env ещё нет, берём адрес базы из docker-compose.yml
    url: process.env.DATABASE_URL ?? "postgresql://fainance:fainance@localhost:5432/fainance",
  },
});
