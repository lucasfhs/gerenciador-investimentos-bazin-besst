import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * Singleton do Prisma. Em desenvolvimento o hot reload preserva `globalThis`; se o client for
 * regenerado (nova migração), a classe muda e a instância antiga é descartada, em vez de
 * continuar servindo um client sem os modelos novos.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; prismaClass?: typeof PrismaClient };

function create() {
  const url = process.env.DATABASE_URL ?? "file:./data/carteira.db";
  return new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
}

const cached = globalForPrisma.prismaClass === PrismaClient ? globalForPrisma.prisma : undefined;
if (!cached && globalForPrisma.prisma) void globalForPrisma.prisma.$disconnect().catch(() => {});

export const prisma = cached ?? create();
if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaClass = PrismaClient;
}
