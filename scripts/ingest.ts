/**
 * npm run ingest                -> daily (padrão)
 * npm run ingest -- daily       -> cotações do dia + recálculo
 * npm run ingest -- weekly      -> cadastro, setores, proventos e desdobramentos + recálculo
 * npm run ingest -- full        -> tudo, inclusive fechamentos de fim de ano dos últimos 10 anos
 * npm run ingest -- issuer TAEE ITSA   -> só proventos/cadastro desses emissores + recálculo
 * npm run ingest -- financials  -> só fundamentos da CVM + recálculo
 * npm run ingest -- snapshots   -> só recalcula os indicadores (sem rede)
 */
import "dotenv/config";
import { ingestCompanies, ingestFinancials, ingestQuotes, ingestSnapshots, ingestYearEnds } from "@/ingest/jobs";
import { prisma } from "@/lib/db";

const log = (m: string) => console.log(`[${new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" })}] ${m}`);

async function main() {
  const [mode = "daily", ...args] = process.argv.slice(2);
  const t0 = Date.now();
  log(`ingestão: ${mode}`);
  switch (mode) {
    case "daily":
      await ingestQuotes(log, 10);
      break;
    case "weekly":
      await ingestQuotes(log, 10);
      await ingestCompanies(log);
      await ingestFinancials(log);
      break;
    case "full":
      await ingestQuotes(log, 45);
      await ingestYearEnds(log);
      await ingestCompanies(log);
      await ingestFinancials(log);
      break;
    case "financials":
      await ingestFinancials(log);
      break;
    case "snapshots":
      break;
    case "issuer":
      await ingestCompanies(log, args.map((a) => a.toUpperCase()));
      break;
    default:
      throw new Error(`modo desconhecido: ${mode}`);
  }
  await ingestSnapshots(log);
  log(`concluído em ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
