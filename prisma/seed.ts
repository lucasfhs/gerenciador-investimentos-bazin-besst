/** `prisma db seed`: perfis de estratégia, carteira perene inicial e radar (ver seed-data.ts). */
import "dotenv/config";
import { prisma } from "../src/lib/db";
import { seedUserData } from "./seed-data";

seedUserData(prisma)
  .then(() => console.log("seed ok: perfis, carteira perene (20 ações) e radar (4 ações)"))
  .finally(() => prisma.$disconnect());
