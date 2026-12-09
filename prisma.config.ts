import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Mesmo padrão de src/lib/db.ts: sem .env (ex.: build da demo na Vercel) usa o banco local.
    url: process.env.DATABASE_URL ?? "file:./data/carteira.db",
  },
});
