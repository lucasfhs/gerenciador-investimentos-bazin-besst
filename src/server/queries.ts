/** Consultas de leitura usadas pelas telas. Tudo vem do banco local; nenhuma chamada externa. */
import { prisma } from "@/lib/db";
import { adjustDividends } from "@/domain/dividends";
import { targetWeights } from "@/domain/portfolio";
import { INCOME_TYPES, type DividendType } from "@/domain/types";
import { parseJson, type Provenance } from "./metrics";
import { parseWeights, type ScoreComponent } from "@/domain/score";
import { getCurrentWeights } from "./investments";

export interface DataStatus {
  lastQuoteDate: string | null;
  lastQuotesRun: string | null;
  lastCompaniesRun: string | null;
  lastCompaniesStatus: string | null;
  lastFinancialsRun: string | null;
}

export async function getDataStatus(): Promise<DataStatus> {
  const [q, quotesRun, compRun, finRun] = await Promise.all([
    prisma.quote.aggregate({ _max: { date: true } }),
    prisma.ingestRun.findFirst({ where: { step: "quotes", status: { in: ["ok", "partial"] } }, orderBy: { startedAt: "desc" } }),
    prisma.ingestRun.findFirst({ where: { step: "companies", status: { in: ["ok", "partial"] } }, orderBy: { startedAt: "desc" } }),
    prisma.ingestRun.findFirst({ where: { step: "financials", status: { in: ["ok", "partial"] } }, orderBy: { startedAt: "desc" } }),
  ]);
  return {
    lastQuoteDate: q._max.date?.toISOString() ?? null,
    lastQuotesRun: quotesRun?.finishedAt?.toISOString() ?? null,
    lastCompaniesRun: compRun?.finishedAt?.toISOString() ?? null,
    lastCompaniesStatus: compRun?.status ?? null,
    lastFinancialsRun: finRun?.finishedAt?.toISOString() ?? null,
  };
}

export interface OpportunityRow {
  ticker: string;
  company: string;
  sector: string | null;
  b3Sector: string | null;
  perennial: boolean;
  price: number | null;
  priceDate: string | null;
  avgVolume: number | null;
  dividends12m: number | null;
  dy12m: number | null;
  avgDividendN: number | null;
  dyAvgN: number | null;
  ceilingPrice: number | null;
  margin: number | null;
  signal: "ABAIXO" | "PERTO" | "ACIMA" | null;
  minYieldUsed: number;
  yearsWithData: number;
  extraordinaryCount: number;
  warnings: string[];
  provenance: Record<string, Provenance>;
  /** Em qual lista a ação está (null = nenhuma). */
  list: "CARTEIRA" | "RADAR" | null;
  // Fase 3
  marketCap: number | null;
  pl: number | null;
  pvp: number | null;
  roe: number | null;
  payout: number | null;
  /** DL/EBITDA para empresas; DL/PL para bancos e seguradoras (ver `leverageKind`). */
  leverage: number | null;
  leverageKind: "EBITDA" | "PL";
  earningsCagr5: number | null;
  yearsPaid10: number | null;
  cutYear: number | null;
  regularity: string | null;
  score: number | null;
  scoreBreakdown: ScoreComponent[];
}

export interface ProfileSummary {
  id: number;
  name: string;
  minYield: number;
  years: number;
  excludeExtraordinary: boolean;
  extraordinaryFactor: number;
  nearThreshold: number;
  perennialSectors: string[];
}

export async function getActiveProfile(): Promise<ProfileSummary | null> {
  const p = (await prisma.strategyProfile.findFirst({ where: { active: true } })) ?? (await prisma.strategyProfile.findFirst());
  if (!p) return null;
  return {
    id: p.id,
    name: p.name,
    minYield: p.minYield,
    years: p.years,
    excludeExtraordinary: p.excludeExtraordinary,
    extraordinaryFactor: p.extraordinaryFactor,
    nearThreshold: p.nearThreshold,
    perennialSectors: parseJson<string[]>(p.perennialSectors, []),
  };
}

export async function getOpportunities(profile: ProfileSummary): Promise<OpportunityRow[]> {
  const snaps = await prisma.metricSnapshot.findMany({ where: { profileId: profile.id } });
  const assets = await prisma.asset.findMany({
    where: { ticker: { in: snaps.map((s) => s.ticker) } },
    select: { ticker: true, shortName: true, company: { select: { name: true, sector: true, sectorManual: true, b3Sector: true, financialFormat: true } } },
  });
  const byTicker = new Map(assets.map((a) => [a.ticker, a]));
  const items = await prisma.portfolioItem.findMany({ select: { ticker: true, list: true } });
  const listOf = new Map(items.map((i) => [i.ticker, i.list as "CARTEIRA" | "RADAR"]));
  const perennial = new Set(profile.perennialSectors);
  return snaps
    .map((s) => {
      const a = byTicker.get(s.ticker);
      const sector = a?.company?.sectorManual ?? a?.company?.sector ?? null;
      return {
        ticker: s.ticker,
        company: a?.company?.name ?? a?.shortName ?? s.ticker,
        sector,
        b3Sector: a?.company?.b3Sector ?? null,
        perennial: sector !== null && perennial.has(sector),
        price: s.price,
        priceDate: s.priceDate?.toISOString() ?? null,
        avgVolume: s.avgVolume,
        dividends12m: s.dividends12m,
        dy12m: s.dy12m,
        avgDividendN: s.avgDividendN,
        dyAvgN: s.dyAvgN,
        ceilingPrice: s.ceilingPrice,
        margin: s.margin,
        signal: s.signal as OpportunityRow["signal"],
        minYieldUsed: s.minYieldUsed,
        yearsWithData: s.yearsWithData,
        extraordinaryCount: s.extraordinaryCount,
        warnings: parseJson<string[]>(s.warnings, []),
        provenance: parseJson<Record<string, Provenance>>(s.provenance, {}),
        list: listOf.get(s.ticker) ?? null,
        marketCap: s.marketCap,
        pl: s.pl,
        pvp: s.pvp,
        roe: s.roe,
        payout: s.payout,
        leverage: a?.company?.financialFormat ? s.netDebtEquity : s.netDebtEbitda,
        leverageKind: (a?.company?.financialFormat ? "PL" : "EBITDA") as OpportunityRow["leverageKind"],
        earningsCagr5: s.earningsCagr5,
        yearsPaid10: s.yearsPaid10,
        cutYear: s.cutYear,
        regularity: s.regularity,
        score: s.score,
        scoreBreakdown: parseJson<ScoreComponent[]>(s.scoreBreakdown, []),
      };
    })
    .sort((x, y) => x.ticker.localeCompare(y.ticker));
}

// ---------- Fase 2 ----------

export async function getProfiles() {
  const ps = await prisma.strategyProfile.findMany({ orderBy: { id: "asc" } });
  return ps.map((p) => ({
    id: p.id,
    name: p.name,
    active: p.active,
    minYield: p.minYield,
    years: p.years,
    excludeExtraordinary: p.excludeExtraordinary,
    extraordinaryFactor: p.extraordinaryFactor,
    nearThreshold: p.nearThreshold,
    perennialSectors: parseJson<string[]>(p.perennialSectors, []),
    sectorYields: parseJson<Record<string, number>>(p.sectorYields, {}),
    scoreWeights: parseWeights(p.scoreWeights),
  }));
}
export type ProfileFull = Awaited<ReturnType<typeof getProfiles>>[number];

/** Todos os setores conhecidos: da B3, correções manuais, alvos e carteira. */
export async function getKnownSectors(): Promise<string[]> {
  const [companies, targets, items] = await Promise.all([
    prisma.company.findMany({ select: { sector: true, sectorManual: true } }),
    prisma.sectorTarget.findMany({ select: { sector: true } }),
    prisma.portfolioItem.findMany({ select: { sector: true } }),
  ]);
  const set = new Set<string>();
  for (const c of companies) {
    if (c.sector) set.add(c.sector);
    if (c.sectorManual) set.add(c.sectorManual);
  }
  for (const t of targets) set.add(t.sector);
  for (const i of items) set.add(i.sector);
  return [...set].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export async function getCompaniesForSectorEdit() {
  const cs = await prisma.company.findMany({
    where: { assets: { some: { active: true } } },
    select: { code: true, name: true, b3Sector: true, sector: true, sectorManual: true, assets: { where: { active: true }, select: { ticker: true } } },
    orderBy: { code: "asc" },
  });
  return cs.map((c) => ({ ...c, tickers: c.assets.map((a) => a.ticker) }));
}

export interface PortfolioRow {
  ticker: string;
  list: "CARTEIRA" | "RADAR";
  sector: string;
  thesis: string;
  manualWeight: number | null;
  company: string;
  active: boolean;
  targetWeight: number | null;
  /** Peso atual depende das compras registradas (fase 4). */
  currentWeight: number | null;
  snapshot: OpportunityRow | null;
}

export async function getPortfolio(profile: ProfileSummary) {
  const [items, targets, opportunities, current] = await Promise.all([
    prisma.portfolioItem.findMany({ orderBy: [{ sector: "asc" }, { ticker: "asc" }] }),
    prisma.sectorTarget.findMany({ orderBy: { weight: "desc" } }),
    getOpportunities(profile),
    getCurrentWeights(profile),
  ]);
  const snapBy = new Map(opportunities.map((o) => [o.ticker, o]));
  const assets = await prisma.asset.findMany({ where: { ticker: { in: items.map((i) => i.ticker) } }, select: { ticker: true, active: true } });
  const activeBy = new Map(assets.map((a) => [a.ticker, a.active]));
  const carteira = items.filter((i) => i.list === "CARTEIRA");
  const tw = targetWeights(
    targets.map((t) => ({ sector: t.sector, weight: t.weight, splitMode: t.splitMode as "EQUAL" | "MANUAL" })),
    carteira.map((i) => ({ ticker: i.ticker, sector: i.sector, manualWeight: i.manualWeight })),
  );
  const rows: PortfolioRow[] = items.map((i) => {
    const snap = snapBy.get(i.ticker) ?? null;
    return {
      ticker: i.ticker,
      list: i.list as "CARTEIRA" | "RADAR",
      sector: i.sector,
      thesis: i.thesis,
      manualWeight: i.manualWeight,
      company: snap?.company ?? i.ticker,
      active: activeBy.get(i.ticker) ?? false,
      targetWeight: i.list === "CARTEIRA" ? (tw.byTicker.get(i.ticker) ?? null) : null,
      // Com posições registradas, ação da carteira sem compra está de fato em 0%.
      currentWeight: i.list === "CARTEIRA" && current.hasPositions ? (current.byTicker.get(i.ticker) ?? 0) : null,
      snapshot: snap,
    };
  });
  const missing = items.filter((i) => !activeBy.get(i.ticker)).map((i) => i.ticker);
  const warnings = [...tw.warnings];
  if (missing.length) warnings.push(`Sem negociação recente (ticker pode ter mudado ou deixado de existir): ${missing.join(", ")}`);
  return {
    rows,
    targets: targets.map((t) => ({ sector: t.sector, weight: t.weight, splitMode: t.splitMode as "EQUAL" | "MANUAL" })),
    warnings,
  };
}

export async function getTickerDetail(rawTicker: string, profile: ProfileSummary) {
  const t = rawTicker.toUpperCase();
  const asset = await prisma.asset.findUnique({ where: { ticker: t }, include: { company: true } });
  if (!asset) return null;
  const [snap, dividends, splits, item, profileRow, financials] = await Promise.all([
    getOpportunities(profile).then((rows) => rows.find((r) => r.ticker === t) ?? null),
    prisma.dividend.findMany({ where: { ticker: t }, orderBy: [{ comDate: "desc" }, { type: "asc" }] }),
    prisma.split.findMany({ where: { ticker: t }, orderBy: { comDate: "desc" } }),
    prisma.portfolioItem.findUnique({ where: { ticker: t } }),
    prisma.strategyProfile.findUniqueOrThrow({ where: { id: profile.id } }),
    prisma.financialPeriod.findMany({ where: { companyCode: asset.companyCode }, orderBy: { periodEnd: "asc" } }),
  ]);
  // Mesma base do cálculo dos indicadores: restituição de capital fica fora.
  const adj = adjustDividends(
    dividends
      .filter((d) => INCOME_TYPES.has(d.type as DividendType))
      .map((d) => ({ type: d.type as DividendType, comDate: d.comDate, value: d.value, extraordinaryManual: d.extraordinaryManual })),
    splits.map((s) => ({ comDate: s.comDate, multiplier: s.multiplier })),
    { factor: profileRow.extraordinaryFactor },
  );
  // adjustDividends reordena por data; reassocia pelo conteúdo.
  const key = (x: { type: string; comDate: Date; value: number }) => `${x.type}|${x.comDate.getTime()}|${x.value}`;
  const adjBy = new Map(adj.map((a) => [key(a), a]));
  return {
    ticker: t,
    company: asset.company,
    especi: asset.especi,
    active: asset.active,
    snapshot: snap,
    item: item ? { list: item.list as "CARTEIRA" | "RADAR", thesis: item.thesis, sector: item.sector } : null,
    splits: splits.map((s) => ({ kind: s.kind, comDate: s.comDate.toISOString(), multiplier: s.multiplier, source: s.source })),
    financials: financials.map((f) => ({
      kind: f.kind as "ANNUAL" | "TTM",
      periodEnd: f.periodEnd.toISOString(),
      netIncome: f.netIncome,
      ebitda: f.ebit === null ? null : f.ebit + (f.da ?? 0),
      equity: f.equity,
      netDebt: f.grossDebt === null ? null : f.grossDebt - (f.cash ?? 0),
      statement: f.statement,
      source: f.source,
      fetchedAt: f.fetchedAt.toISOString(),
    })),
    /** Total ajustado por ano-calendário (data-com), para o gráfico. */
    annualDividends: (() => {
      const m = new Map<number, { regular: number; extra: number }>();
      for (const a of adj) {
        const y = a.comDate.getUTCFullYear();
        const x = m.get(y) ?? { regular: 0, extra: 0 };
        if (a.extraordinary) x.extra += a.adjustedValue;
        else x.regular += a.adjustedValue;
        m.set(y, x);
      }
      return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([year, v]) => ({ year, ...v }));
    })(),
    dividends: dividends.map((d) => {
      const a = adjBy.get(key(d));
      return {
        id: d.id,
        type: d.type,
        comDate: d.comDate.toISOString(),
        paymentDate: d.paymentDate?.toISOString() ?? null,
        approvedOn: d.approvedOn?.toISOString() ?? null,
        value: d.value,
        adjustedValue: a?.adjustedValue ?? d.value,
        extraordinary: a?.extraordinary ?? false,
        extraordinaryManual: d.extraordinaryManual,
        source: d.source,
        fetchedAt: d.fetchedAt.toISOString(),
      };
    }),
  };
}
