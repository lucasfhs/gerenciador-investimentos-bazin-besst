/**
 * Recalcula a tabela MetricSnapshot a partir dos dados brutos do banco.
 * Roda ao fim de cada ingestão (e, na fase 2, ao mudar um perfil). A interface só lê os snapshots.
 */
import { prisma } from "@/lib/db";
import type { MetricSnapshot } from "@/generated/prisma/client";
import { ceilingPrice, dividendYield, marginToCeiling, resolveMinYield, signalFor } from "@/domain/bazin";
import { adjustDividends, averageAnnualDividend, averageDividendYield, dividends12m } from "@/domain/dividends";
import { adjustPerShare } from "@/domain/splits";
import { cagr, dividendConsistency, marketCap, netDebtToEbitda, netDebtToEquity, payoutRatio, priceEarnings, priceToBook, returnOnEquity } from "@/domain/fundamentals";
import { computeScore, parseWeights } from "@/domain/score";
import { INCOME_TYPES, type DividendType, type SplitEvent } from "@/domain/types";

export interface Provenance {
  source: string;
  at: string; // ISO
}

function groupBy<T, K>(items: T[], key: (t: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const it of items) {
    const k = key(it);
    const arr = m.get(k);
    if (arr) arr.push(it);
    else m.set(k, [it]);
  }
  return m;
}

export function parseJson<T>(s: string | null | undefined, fallback: T): T {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

/** Considera ativo o papel negociado nos 30 dias anteriores ao último pregão disponível. */
export async function refreshActiveFlags(): Promise<Date | null> {
  const last = await prisma.quote.aggregate({ _max: { date: true } });
  const lastDate = last._max.date;
  if (!lastDate) return null;
  const cutoff = new Date(lastDate.getTime() - 30 * 86_400_000);
  await prisma.asset.updateMany({ data: { active: false } });
  await prisma.asset.updateMany({ where: { lastQuoteDate: { gte: cutoff } }, data: { active: true } });
  return lastDate;
}

type FinancialRow = Awaited<ReturnType<typeof prisma.financialPeriod.findMany>>[number];

interface CompanyFundamentals {
  marketCap: number | null;
  pl: number | null;
  pvp: number | null;
  roe: number | null;
  payout: number | null;
  netDebtEbitda: number | null;
  netDebtEquity: number | null;
  earningsCagr5: number | null;
  financialsRef: Date | null;
  financialFormat: boolean;
  statement: string | null;
  warnings: string[];
}

/** Escolhe o papel de referência de uma classe: o mais líquido com a especificação pedida. */
function classTicker<T extends { especi: string; avgVolume: number | null }>(assets: T[], cls: "ON" | "PN"): T | undefined {
  return assets
    .filter((a) => (cls === "ON" ? a.especi === "ON" : a.especi.startsWith("PN")))
    .sort((a, b) => (b.avgVolume ?? 0) - (a.avgVolume ?? 0))[0];
}

export interface RecomputeOptions {
  /** Gera alertas de "cruzou o teto para baixo" comparando com os snapshots anteriores (só na ingestão). */
  alerts?: boolean;
}

/** Parâmetros de um perfil que entram no cálculo (mesmo formato da tabela StrategyProfile). */
export interface ProfileParams {
  id: number;
  minYield: number;
  sectorYields: string;
  years: number;
  excludeExtraordinary: boolean;
  extraordinaryFactor: number;
  nearThreshold: number;
  scoreWeights: string;
}

/** Dados de mercado usados no cálculo. Só leitura: serve também ao banco só leitura da versão demo. */
export async function loadMarketData() {
  const last = await prisma.quote.aggregate({ _max: { date: true } });
  const assets = await prisma.asset.findMany({ where: { active: true }, include: { company: true } });
  const tickers = assets.map((a) => a.ticker);
  const [quotes, dividends, splits, financials] = await Promise.all([
    prisma.quote.findMany({ where: { ticker: { in: tickers } }, orderBy: { date: "asc" } }),
    prisma.dividend.findMany({ where: { ticker: { in: tickers } } }),
    prisma.split.findMany({ where: { ticker: { in: tickers } } }),
    prisma.financialPeriod.findMany({ orderBy: { periodEnd: "asc" } }),
  ]);
  return { lastDate: last._max.date, assets, quotes, dividends, splits, financials };
}
export type MarketData = Awaited<ReturnType<typeof loadMarketData>>;

/** Indicadores por papel e perfil, sem gravar nada. Mesmo cálculo para a ingestão e para os perfis da demo. */
export function computeSnapshotRows(market: MarketData, profiles: ProfileParams[]) {
  const { assets, quotes, dividends, splits, financials } = market;
  const lastDate = market.lastDate;
  if (!lastDate) return [];
  const quotesBy = groupBy(quotes, (q) => q.ticker);
  const divsBy = groupBy(dividends, (d) => d.ticker);
  const splitsBy = groupBy(splits, (s) => s.ticker);
  const finBy = groupBy(financials, (f) => f.companyCode);

  const ref = lastDate; // data de referência = último pregão com dados
  const refYear = ref.getUTCFullYear();
  const now = new Date();

  // ---------- 1ª etapa: dados por papel que não dependem do perfil ----------
  const base = assets.map((asset) => {
    const q = quotesBy.get(asset.ticker) ?? [];
    const last = q[q.length - 1];
    const recent = q.filter((x) => x.date.getTime() > ref.getTime() - 45 * 86_400_000).slice(-21);
    const avgVolume = recent.length ? recent.reduce((s, x) => s + x.volume, 0) / recent.length : null;
    const sp: SplitEvent[] = (splitsBy.get(asset.ticker) ?? []).map((s) => ({ comDate: s.comDate, multiplier: s.multiplier }));
    // Restituição de capital fica guardada (calendário), mas não entra em DY nem no preço-teto.
    const rawDivs = (divsBy.get(asset.ticker) ?? []).filter((d) => INCOME_TYPES.has(d.type as DividendType));
    const known = asset.company?.dividendsFetchedAt != null;
    const d12 = known ? dividends12m(adjustDividends(rawDivs.map((d) => ({ type: d.type as DividendType, comDate: d.comDate, value: d.value })), sp), ref) : null;
    return { asset, q, last, avgVolume, sp, rawDivs, d12, especi: asset.especi };
  });

  // ---------- 2ª etapa: fundamentos por empresa ----------
  const fundamentals = new Map<string, CompanyFundamentals>();
  for (const [code, list] of groupBy(base, (b) => b.asset.companyCode)) {
    const company = list[0].asset.company;
    const fins = finBy.get(code) ?? [];
    const ttmRow: FinancialRow | undefined = fins.filter((f) => f.kind === "TTM").at(-1);
    const annual = fins.filter((f) => f.kind === "ANNUAL");
    const warnings: string[] = [];
    const on = classTicker(list.map((b) => ({ ...b, avgVolume: b.avgVolume })), "ON");
    const pn = classTicker(list.map((b) => ({ ...b, avgVolume: b.avgVolume })), "PN");
    const mc = marketCap(
      { shares: company?.sharesOn ?? null, price: on?.last?.close ?? null },
      { shares: company?.sharesPn ?? null, price: pn?.last?.close ?? null },
    );
    if (mc.approximated) warnings.push("Valor de mercado aproximado: uma classe de ação não tem cotação própria");
    // Proventos totais pagos (12m) = Σ provento por ação da classe × ações da classe.
    const dOn = on?.d12 ?? pn?.d12 ?? null;
    const dPn = pn?.d12 ?? on?.d12 ?? null;
    const totalDiv =
      dOn === null && dPn === null ? null : (company?.sharesOn ?? 0) * (dOn ?? 0) + (company?.sharesPn ?? 0) * (dPn ?? 0);
    const financialFormat = company?.financialFormat ?? false;
    const ni = ttmRow?.netIncome ?? null;
    const last5 = annual.at(-1);
    const first5 = annual.find((f) => last5 && f.periodEnd.getUTCFullYear() === last5.periodEnd.getUTCFullYear() - 5);
    if (!ttmRow) warnings.push("Sem demonstrações financeiras da CVM");
    fundamentals.set(code, {
      marketCap: mc.value,
      pl: priceEarnings(mc.value, ni),
      pvp: priceToBook(mc.value, ttmRow?.equity ?? null),
      roe: returnOnEquity(ni, ttmRow?.equity ?? null),
      payout: payoutRatio(totalDiv, ni),
      netDebtEbitda: financialFormat ? null : netDebtToEbitda(ttmRow?.grossDebt ?? null, ttmRow?.cash ?? null, ttmRow?.ebit ?? null, ttmRow?.da ?? null),
      netDebtEquity: financialFormat ? netDebtToEquity(ttmRow?.grossDebt ?? null, ttmRow?.cash ?? null, ttmRow?.equity ?? null) : null,
      earningsCagr5: cagr(first5?.netIncome ?? null, last5?.netIncome ?? null, 5),
      financialsRef: ttmRow?.periodEnd ?? null,
      financialFormat,
      statement: ttmRow ? (ttmRow.statement === "ITR" ? "12 meses até o último ITR" : "último exercício (DFP)") : null,
      warnings,
    });
  }

  // ---------- 3ª etapa: indicadores por perfil ----------
  const rows: MetricSnapshot[] = [];
  for (const b of base) {
    const { asset, q, last, avgVolume, sp, rawDivs } = b;
    const sector = asset.company?.sectorManual ?? asset.company?.sector ?? null;
    const f = fundamentals.get(asset.companyCode)!;

    const yearEnd = new Map<number, number>();
    for (const x of q) {
      const y = x.date.getUTCFullYear();
      if (y < refYear && x.date.getUTCMonth() === 11) yearEnd.set(y, adjustPerShare(x.close, x.date, sp));
    }
    const firstQuote = q[0]?.date ?? null;
    const firstDiv = rawDivs.reduce<Date | null>((m, d) => (m === null || d.comDate < m ? d.comDate : m), null);
    const historyStart = [firstQuote, firstDiv].filter((d): d is Date => d !== null).sort((a, c) => a.getTime() - c.getTime())[0] ?? null;
    const divSources = [...new Set(rawDivs.map((d) => d.source))];
    // Proventos só são "conhecidos" se o emissor foi consultado com sucesso; sem isso, mostramos "—", nunca zero.
    const divFetchedAt = asset.company?.dividendsFetchedAt ?? null;
    const divSourceLabel = divSources.length ? divSources.join(" + ") : (asset.company?.dividendsSource ?? "");

    for (const profile of profiles) {
      const warnings: string[] = [...f.warnings];
      const adj = adjustDividends(
        rawDivs.map((d) => ({ type: d.type as DividendType, comDate: d.comDate, paymentDate: d.paymentDate, value: d.value, extraordinaryManual: d.extraordinaryManual })),
        sp,
        { factor: profile.extraordinaryFactor },
      );
      const minYield = resolveMinYield(profile.minYield, parseJson(profile.sectorYields, {}), sector);
      const price = last?.close ?? null;
      const knownDividends = divFetchedAt !== null;
      const avg = averageAnnualDividend(adj, ref, profile.years, profile.excludeExtraordinary, knownDividends ? historyStart : null);
      const d12 = knownDividends ? dividends12m(adj, ref) : null;
      const dyAvg = averageDividendYield(adj, yearEnd, refYear, profile.years, profile.excludeExtraordinary);
      const ceiling = ceilingPrice(avg.value, minYield);
      const margin = marginToCeiling(ceiling, price);
      const cons = knownDividends ? dividendConsistency(adj, refYear, profile.excludeExtraordinary) : null;
      const leverage = f.financialFormat ? f.netDebtEquity : f.netDebtEbitda;
      const score = computeScore(
        {
          dyAvg: dyAvg.value,
          minYield,
          yearsPaid10: cons?.yearsPaid10 ?? null,
          cutYear: cons?.cutYear ?? null,
          payout: f.payout,
          roe: f.roe,
          leverage,
          leverageKind: f.financialFormat ? "PL" : "EBITDA",
          margin,
        },
        parseWeights(profile.scoreWeights),
      );

      if (!last || last.date.getTime() < ref.getTime() - 7 * 86_400_000) warnings.push("Sem cotação na última semana");
      if (!knownDividends) warnings.push("Proventos ainda não consultados (rode a ingestão semanal)");
      else if (rawDivs.length === 0) warnings.push("Nenhum provento registrado na fonte");
      if (avg.shortHistory) warnings.push(`Histórico menor que ${profile.years} anos: média dividida por ${profile.years} (conservador)`);
      if (knownDividends && avg.yearsWithPayment < Math.ceil(profile.years / 2))
        warnings.push(`Pagou proventos em só ${avg.yearsWithPayment} de ${profile.years} anos: teto pouco confiável`);
      if (avg.excludedExtraordinary > 0) warnings.push(`${avg.excludedExtraordinary} provento(s) extraordinário(s) excluído(s) da média`);
      if (dyAvg.yearsUsed > 0 && dyAvg.yearsUsed < profile.years) warnings.push(`DY médio calculado com ${dyAvg.yearsUsed} de ${profile.years} anos (falta preço de fim de ano)`);
      if (divSources.includes("Yahoo Finance")) warnings.push("Proventos via Yahoo: sem distinção dividendo/JCP e com data-com estimada");
      if (cons?.cutYear) warnings.push(`Corte de proventos em ${cons.cutYear} (queda > 25% sobre o ano anterior)`);

      const provenance: Record<string, Provenance> = {};
      if (last) provenance.price = { source: last.source, at: last.date.toISOString() };
      if (divFetchedAt) provenance.dividends = { source: divSourceLabel, at: divFetchedAt.toISOString() };
      if (asset.company) provenance.sector = { source: asset.company.sectorManual ? "Correção manual" : asset.company.source, at: asset.company.fetchedAt.toISOString() };
      if (f.financialsRef) provenance.financials = { source: `CVM (${f.statement})`, at: f.financialsRef.toISOString() };

      rows.push({
        ticker: asset.ticker,
        profileId: profile.id,
        price,
        priceDate: last?.date ?? null,
        avgVolume,
        dividends12m: d12,
        dy12m: dividendYield(d12, price),
        avgDividendN: avg.value,
        dyAvgN: dyAvg.value,
        ceilingPrice: ceiling,
        margin,
        signal: signalFor(price, ceiling, profile.nearThreshold),
        minYieldUsed: minYield,
        yearsWithData: avg.yearsWithPayment,
        extraordinaryCount: adj.filter((e) => e.extraordinary).length,
        marketCap: f.marketCap,
        pl: f.pl,
        pvp: f.pvp,
        roe: f.roe,
        payout: f.payout,
        netDebtEbitda: f.netDebtEbitda,
        netDebtEquity: f.netDebtEquity,
        earningsCagr5: f.earningsCagr5,
        financialsRef: f.financialsRef,
        yearsPaid10: cons?.yearsPaid10 ?? null,
        cutYear: cons?.cutYear ?? null,
        regularity: cons?.regularity ?? null,
        score: score.score,
        scoreBreakdown: JSON.stringify(score.components),
        warnings: JSON.stringify(warnings),
        provenance: JSON.stringify(provenance),
        computedAt: now,
      });
    }
  }

  return rows;
}
export type SnapshotRow = MetricSnapshot;

export async function recomputeSnapshots(opts: RecomputeOptions = {}): Promise<{ assets: number; profiles: number; alerts: number }> {
  const lastDate = await refreshActiveFlags();
  const profiles = await prisma.strategyProfile.findMany();
  if (!lastDate || profiles.length === 0) return { assets: 0, profiles: profiles.length, alerts: 0 };
  const market = await loadMarketData();
  const assets = market.assets;
  const rows = computeSnapshotRows(market, profiles);

  // ---------- Alertas: carteira/radar que cruzaram o teto para baixo no perfil ativo ----------
  let alerts = 0;
  const active = profiles.find((p) => p.active) ?? profiles[0];
  if (opts.alerts) {
    const [previous, items] = await Promise.all([
      prisma.metricSnapshot.findMany({ where: { profileId: active.id }, select: { ticker: true, signal: true } }),
      prisma.portfolioItem.findMany({ select: { ticker: true, list: true } }),
    ]);
    const prevSignal = new Map(previous.map((p) => [p.ticker, p.signal]));
    const watched = new Map(items.map((i) => [i.ticker, i.list]));
    for (const r of rows) {
      if (r.profileId !== active.id || !watched.has(r.ticker)) continue;
      const before = prevSignal.get(r.ticker);
      if (before && before !== "ABAIXO" && r.signal === "ABAIXO" && r.price !== null && r.ceilingPrice !== null && r.priceDate) {
        const where = watched.get(r.ticker) === "CARTEIRA" ? "carteira" : "radar";
        await prisma.alert.upsert({
          where: { ticker_kind_date_profile: { ticker: r.ticker, kind: "CRUZOU_TETO", date: r.priceDate, profile: active.name } },
          create: {
            ticker: r.ticker,
            kind: "CRUZOU_TETO",
            date: r.priceDate,
            price: r.price,
            ceiling: r.ceilingPrice,
            profile: active.name,
            message: `${r.ticker} (${where}) cruzou o preço-teto para baixo: cotação ${r.price.toFixed(2).replace(".", ",")} ≤ teto ${r.ceilingPrice.toFixed(2).replace(".", ",")}`,
          },
          update: {},
        });
        alerts++;
      }
    }
  }

  await prisma.$transaction([prisma.metricSnapshot.deleteMany(), prisma.metricSnapshot.createMany({ data: rows })]);
  return { assets: assets.length, profiles: profiles.length, alerts };
}
