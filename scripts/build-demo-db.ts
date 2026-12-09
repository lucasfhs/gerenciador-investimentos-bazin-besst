/**
 * Gera demo/demo.db, o banco da versão demo (deploy na Vercel), a partir do banco local.
 *
 *   npm run demo:db
 *
 * Copia data/carteira.db (sem alterá-lo) e, na cópia: apaga todos os dados pessoais, recria a
 * carteira do seed, insere operações de exemplo com preços de fechamento reais e recalcula os
 * indicadores. Dados de mercado (cotações, proventos, CVM) e correções de setor são mantidos.
 */
import path from "node:path";
import { existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import Database from "better-sqlite3";

const root = path.resolve(import.meta.dirname, "..");
const source = path.join(root, "data", "carteira.db");
const target = path.join(root, "demo", "demo.db");
const EXAMPLE_NOTE = "Exemplo da demo"; // igual a DEMO_EXAMPLE_NOTE (src/lib/demo.ts)

/** Compras fictícias; data = último pregão do ano (ou o pregão indicado), preço = fechamento real. */
const EXAMPLES: { ticker: string; quantity: number; year?: number; on?: string }[] = [
  { ticker: "TAEE11", quantity: 100, year: 2023 },
  { ticker: "BBAS3", quantity: 150, year: 2023 },
  { ticker: "ITSA4", quantity: 300, year: 2024 },
  { ticker: "BBSE3", quantity: 80, year: 2024 },
  { ticker: "CMIG4", quantity: 200, year: 2025 },
  { ticker: "SAPR4", quantity: 400, year: 2025 },
  { ticker: "CXSE3", quantity: 100, on: "2026-11-03" },
  { ticker: "TAEE11", quantity: 50, on: "2026-11-03" },
];

async function main() {
  if (!existsSync(source)) throw new Error("data/carteira.db não existe: rode `npm run setup` e `npm run ingest -- full` antes.");
  mkdirSync(path.dirname(target), { recursive: true });
  rmSync(target, { force: true });
  {
    const db = new Database(source, { readonly: true });
    await db.backup(target);
    db.close();
  }

  // O client do Prisma lê DATABASE_URL ao ser importado: aponta para a cópia antes.
  delete process.env.DEMO_MODE;
  delete process.env.NEXT_PUBLIC_DEMO_MODE;
  process.env.DATABASE_URL = `file:${target}`;
  const { prisma } = await import("../src/lib/db");
  const { recomputeSnapshots } = await import("../src/server/metrics");
  const { seedUserData } = await import("../prisma/seed-data");

  try {
    await prisma.$transaction([
      prisma.transaction.deleteMany(),
      prisma.alert.deleteMany(),
      prisma.setting.deleteMany(),
      prisma.portfolioItem.deleteMany(),
      prisma.sectorTarget.deleteMany(),
      prisma.strategyProfile.deleteMany(), // snapshots saem em cascata
      prisma.ingestRun.updateMany({ data: { details: "{}" } }), // log local (caminhos, mensagens) não vai para o deploy
    ]);
    await seedUserData(prisma);

    for (const ex of EXAMPLES) {
      const where = ex.on
        ? { ticker: ex.ticker, date: { gte: new Date(`${ex.on}T00:00:00Z`) } }
        : { ticker: ex.ticker, date: { gte: new Date(`${ex.year}-01-01T00:00:00Z`), lt: new Date(`${ex.year! + 1}-01-01T00:00:00Z`) } };
      const quote = await prisma.quote.findFirst({ where, orderBy: { date: ex.on ? "asc" : "desc" } });
      if (!quote) throw new Error(`Sem cotação de ${ex.ticker} para ${ex.on ?? ex.year}`);
      await prisma.transaction.create({
        data: { date: quote.date, ticker: ex.ticker, side: "COMPRA", quantity: ex.quantity, price: quote.close, fees: 0, note: EXAMPLE_NOTE },
      });
      console.log(`exemplo: ${ex.quantity} ${ex.ticker} em ${quote.date.toISOString().slice(0, 10)} a R$ ${quote.close.toFixed(2)}`);
    }

    const r = await recomputeSnapshots();
    console.log(`indicadores: ${r.assets} papéis × ${r.profiles} perfis`);

    // Conferência: nada pessoal além do seed e das operações de exemplo.
    const [foreignTx, settings, alerts] = await Promise.all([
      prisma.transaction.count({ where: { note: { not: EXAMPLE_NOTE } } }),
      prisma.setting.count(),
      prisma.alert.count(),
    ]);
    if (foreignTx || settings || alerts) throw new Error(`dados pessoais na cópia: ${foreignTx} operações, ${settings} configurações, ${alerts} alertas`);
  } finally {
    await prisma.$disconnect();
  }

  // Só leitura na Vercel: sem WAL (exigiria escrever arquivos ao lado) e compactado.
  const db = new Database(target);
  db.pragma("journal_mode = DELETE");
  db.exec("VACUUM");
  db.close();
  console.log(`ok: ${path.relative(root, target)} (${(statSync(target).size / 1024 / 1024).toFixed(1)} MB)`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
