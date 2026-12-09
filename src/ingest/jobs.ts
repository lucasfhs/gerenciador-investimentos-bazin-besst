/**
 * Jobs de ingestão. Cada etapa registra um IngestRun com contagens e falhas.
 * - quotes:     cotações diárias (COTAHIST) dos últimos dias úteis ainda não carregados
 * - yearEnds:   fechamento do último pregão de cada um dos últimos 10 anos (para o DY médio)
 * - companies:  cadastro, setor, proventos e desdobramentos por emissor (B3; fallback Yahoo)
 * - snapshots:  recálculo dos indicadores
 */
import { prisma } from "@/lib/db";
import { calDate, parseBrDate, todaySP } from "@/domain/dates";
import { multiplierFromB3 } from "@/domain/splits";
import { mapLimit } from "./http";
import { COTAHIST_SOURCE, fetchCotahistDaily } from "./sources/b3Cotahist";
import {
  B3_CADASTRO_SOURCE,
  B3_PROVENTOS_SOURCE,
  fetchCashHistory,
  fetchDetail,
  fetchSupplement,
} from "./sources/b3Companies";
import { isShareSpec, issuerCode, mapB3DividendLabel, mapB3Sector, matchTypeStock, parseBrNumber, type CotahistRow } from "./sources/b3Parse";
import { fetchYahooDividends, YAHOO_SOURCE } from "./sources/yahoo";
import { CVM_SOURCE, loadCvmYear } from "./sources/cvm";
import { extractPeriod, latestPeriodEnd, ttm, type CvmRow, type ExtractedPeriod, type StatementSet } from "./sources/cvmParse";
import { recomputeSnapshots } from "@/server/metrics";

type Log = (msg: string) => void;

async function run<T extends object>(job: string, step: string, log: Log, fn: () => Promise<T>): Promise<T | null> {
  const rec = await prisma.ingestRun.create({ data: { job, step, startedAt: new Date(), status: "running" } });
  try {
    const details = await fn();
    const status = "failures" in details && Array.isArray(details.failures) && details.failures.length ? "partial" : "ok";
    await prisma.ingestRun.update({ where: { id: rec.id }, data: { finishedAt: new Date(), status, details: JSON.stringify(details) } });
    log(`✔ ${step}: ${JSON.stringify(details).slice(0, 400)}`);
    return details;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await prisma.ingestRun.update({ where: { id: rec.id }, data: { finishedAt: new Date(), status: "error", details: JSON.stringify({ error: msg }) } });
    log(`✖ ${step}: ${msg}`);
    return null;
  }
}

const isWeekend = (d: Date) => d.getUTCDay() === 0 || d.getUTCDay() === 6;
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

/** Grava um arquivo COTAHIST: cria emissores/papéis que faltarem e as cotações. */
async function storeCotahist(rows: CotahistRow[], onlyKnownTickers = false): Promise<number> {
  const fetchedAt = new Date();
  let stored = 0;
  const known = onlyKnownTickers ? await prisma.asset.findMany({ select: { ticker: true, isin: true } }) : [];
  const byIsin = new Map(known.filter((a) => a.isin).map((a) => [a.isin!, a.ticker]));
  const knownSet = new Set(known.map((a) => a.ticker));

  await prisma.$transaction(
    async (tx) => {
      for (const r of rows) {
        if (!isShareSpec(r.especi)) continue; // índices e outros instrumentos fora de ações/units
        let ticker = r.ticker;
        if (onlyKnownTickers) {
          // Para preços antigos: usa o ticker atual; se mudou de código, tenta pelo ISIN.
          if (!knownSet.has(ticker)) {
            const viaIsin = byIsin.get(r.isin);
            if (!viaIsin) continue;
            ticker = viaIsin;
          }
        } else {
          const code = issuerCode(r.ticker);
          await tx.company.upsert({
            where: { code },
            create: { code, name: r.shortName, tradingName: r.shortName, source: COTAHIST_SOURCE, fetchedAt },
            update: {},
          });
          const prev = await tx.asset.findUnique({ where: { ticker }, select: { lastQuoteDate: true } });
          const newer = !prev?.lastQuoteDate || prev.lastQuoteDate <= r.date;
          await tx.asset.upsert({
            where: { ticker },
            create: { ticker, companyCode: code, isin: r.isin, especi: r.especi, shortName: r.shortName, lastQuoteDate: r.date },
            update: newer ? { isin: r.isin, especi: r.especi, shortName: r.shortName, lastQuoteDate: r.date } : {},
          });
        }
        const data = { open: r.open, high: r.high, low: r.low, close: r.close, volume: r.volume, trades: r.trades, source: COTAHIST_SOURCE, fetchedAt };
        await tx.quote.upsert({ where: { ticker_date: { ticker, date: r.date } }, create: { ticker, date: r.date, ...data }, update: data });
        stored++;
      }
    },
    { timeout: 120_000 },
  );
  return stored;
}

export async function ingestQuotes(log: Log, lookbackDays = 45) {
  return run("daily", "quotes", log, async () => {
    const today = todaySP();
    const loaded: string[] = [];
    const missing: string[] = [];
    for (let i = lookbackDays; i >= 0; i--) {
      const d = addDays(today, -i);
      if (isWeekend(d)) continue;
      const has = await prisma.quote.findFirst({ where: { date: d }, select: { ticker: true } });
      if (has && i > 3) continue; // dias recentes são recarregados (arquivo pode sair tarde)
      const rows = await fetchCotahistDaily(d);
      if (!rows) {
        missing.push(d.toISOString().slice(0, 10));
        continue;
      }
      await storeCotahist(rows);
      loaded.push(`${d.toISOString().slice(0, 10)} (${rows.length})`);
    }
    return { loaded, semArquivo: missing };
  });
}

export async function ingestYearEnds(log: Log, years = 10) {
  return run("full", "yearEnds", log, async () => {
    const thisYear = todaySP().getUTCFullYear();
    const loaded: string[] = [];
    const failures: string[] = [];
    for (let y = thisYear - years; y < thisYear; y++) {
      const exists = await prisma.quote.findFirst({ where: { date: { gte: calDate(y, 12, 20), lte: calDate(y, 12, 31) } } });
      if (exists) continue;
      let done = false;
      for (let day = 31; day >= 20 && !done; day--) {
        const d = calDate(y, 12, day);
        if (isWeekend(d)) continue;
        const rows = await fetchCotahistDaily(d);
        if (rows && rows.length) {
          const n = await storeCotahist(rows, true);
          loaded.push(`${d.toISOString().slice(0, 10)} (${n})`);
          done = true;
        }
      }
      if (!done) failures.push(String(y));
    }
    return { loaded, failures };
  });
}

function prevBusinessDay(d: Date): Date {
  let x = addDays(d, -1);
  while (isWeekend(x)) x = addDays(x, -1);
  return x;
}

interface DivRow {
  ticker: string;
  type: string;
  comDate: Date;
  approvedOn: Date | null;
  paymentDate: Date | null;
  value: number;
  relatedTo: string | null;
  source: string;
}

/** Substitui os proventos automáticos de um emissor, preservando decisões manuais de "extraordinário". */
async function replaceDividends(tickers: string[], rows: DivRow[], source: string) {
  const fetchedAt = new Date();
  const key = (r: { ticker: string; type: string; comDate: Date; value: number }) => `${r.ticker}|${r.type}|${r.comDate.getTime()}|${r.value}`;
  const unique = [...new Map(rows.map((r) => [key(r), r])).values()];
  await prisma.$transaction(
    async (tx) => {
      const existing = await tx.dividend.findMany({ where: { ticker: { in: tickers } } });
      const manual = new Map(existing.filter((e) => e.extraordinaryManual !== null).map((e) => [key(e), e.extraordinaryManual]));
      await tx.dividend.deleteMany({ where: { ticker: { in: tickers } } });
      if (unique.length) {
        await tx.dividend.createMany({
          data: unique.map((r) => ({ ...r, extraordinaryManual: manual.get(key(r)) ?? null, fetchedAt })),
        });
      }
      const code = issuerCode(tickers[0]);
      await tx.company.update({ where: { code }, data: { dividendsFetchedAt: fetchedAt, dividendsSource: source } });
    },
    { timeout: 60_000 },
  );
}

/**
 * Regras:
 * - histórico e recentes se sobrepõem no tempo, mas nenhum provento coincide → é outra empresa: erro;
 * - histórico termina antes dos recentes (atraso da B3) → aceita e junta as duas listas;
 * - lacuna de mais de 2 anos entre o fim do histórico e os recentes → histórico incompleto: erro (vai para o Yahoo).
 */
export function checkHistoryAgainstRecent(
  history: { comDate: Date | null; value: number | null }[],
  recent: { comDate: Date | null; value: number | null }[],
  name: string,
) {
  const h = history.filter((x): x is { comDate: Date; value: number } => !!x.comDate && x.value !== null);
  const r = recent.filter((x): x is { comDate: Date; value: number } => !!x.comDate && x.value !== null);
  if (!h.length || !r.length) return;
  const key = (x: { comDate: Date; value: number }) => `${x.comDate.getTime()}|${x.value}`;
  const hk = new Set(h.map(key));
  if (r.some((x) => hk.has(key(x)))) return;
  const hMax = Math.max(...h.map((x) => x.comDate.getTime()));
  const rMin = Math.min(...r.map((x) => x.comDate.getTime()));
  if (hMax >= rMin) throw new Error(`histórico de proventos não confere com o emissor (${name})`);
  if (rMin - hMax > 2 * 365 * 86_400_000) throw new Error(`histórico de proventos da B3 incompleto (${name})`);
}

async function ingestIssuer(issuer: string): Promise<{ dividends: number; splits: number; unmatched: string[] }> {
  const assets = await prisma.asset.findMany({ where: { companyCode: issuer }, select: { ticker: true, especi: true, isin: true } });
  const tickers = assets.map((a) => a.ticker);
  const sup = await fetchSupplement(issuer);
  if (!sup) throw new Error("emissor não encontrado na B3");

  const fetchedAt = new Date();
  const detail = sup.codeCVM ? await fetchDetail(sup.codeCVM) : null;
  const isinToTicker = new Map<string, string>();
  for (const a of assets) if (a.isin) isinToTicker.set(a.isin, a.ticker);
  for (const oc of detail?.otherCodes ?? []) if (tickers.includes(oc.code)) isinToTicker.set(oc.isin, oc.code);

  await prisma.company.update({
    where: { code: issuer },
    data: {
      codeCvm: sup.codeCVM ?? null,
      tradingName: sup.tradingName.trim(),
      sharesOn: parseBrNumber(sup.numberCommonShares),
      sharesPn: parseBrNumber(sup.numberPreferredShares),
      ...(detail
        ? {
            name: detail.companyName.trim(),
            cnpj: detail.cnpj ?? null,
            b3Sector: detail.industryClassification ?? null,
            sector: mapB3Sector(detail.industryClassification),
          }
        : {}),
      source: B3_CADASTRO_SOURCE,
      fetchedAt,
    },
  });

  // Histórico completo (sem data de pagamento) + recentes (com data de pagamento).
  const history = await fetchCashHistory(issuer, sup.tradingName);
  const rows: DivRow[] = [];
  const unmatched = new Set<string>();
  for (const h of history) {
    const ticker = matchTypeStock(h.typeStock, assets);
    const comDate = parseBrDate(h.lastDatePriorEx);
    const per = parseBrNumber(h.quotedPerShares) ?? 1;
    const raw = parseBrNumber(h.valueCash);
    const value = raw === null ? null : raw / (per > 0 ? per : 1);
    if (!ticker) {
      unmatched.add(h.typeStock);
      continue;
    }
    if (!comDate || value === null || value <= 0) continue;
    rows.push({ ticker, type: mapB3DividendLabel(h.corporateAction), comDate, approvedOn: parseBrDate(h.dateApproval), paymentDate: null, value, relatedTo: null, source: B3_PROVENTOS_SOURCE });
  }
  const index = new Map(rows.map((r) => [`${r.ticker}|${r.type}|${r.comDate.getTime()}|${r.value}`, r]));

  // A busca do histórico é por nome aproximado e às vezes atrasa: confere com os proventos recentes do emissor.
  checkHistoryAgainstRecent(
    history.map((h) => ({ comDate: parseBrDate(h.lastDatePriorEx), value: parseBrNumber(h.valueCash) })),
    (sup.cashDividends ?? []).map((c) => ({ comDate: parseBrDate(c.lastDatePrior), value: parseBrNumber(c.rate) })),
    sup.tradingName.trim(),
  );

  for (const c of sup.cashDividends ?? []) {
    const ticker = isinToTicker.get(c.isinCode);
    const comDate = parseBrDate(c.lastDatePrior);
    const value = parseBrNumber(c.rate);
    if (!ticker || !comDate || value === null || value <= 0) continue;
    const type = mapB3DividendLabel(c.label);
    const k = `${ticker}|${type}|${comDate.getTime()}|${value}`;
    const hit = index.get(k);
    if (hit) {
      hit.paymentDate = parseBrDate(c.paymentDate);
      hit.relatedTo = c.relatedTo ?? null;
    } else {
      const r = { ticker, type, comDate, approvedOn: parseBrDate(c.approvedOn), paymentDate: parseBrDate(c.paymentDate), value, relatedTo: c.relatedTo ?? null, source: B3_PROVENTOS_SOURCE };
      rows.push(r);
      index.set(k, r);
    }
  }
  await replaceDividends(tickers, rows, B3_PROVENTOS_SOURCE);

  // Desdobramentos, grupamentos e bonificações.
  const splitRows = [];
  for (const s of sup.stockDividends ?? []) {
    const ticker = isinToTicker.get(s.isinCode);
    const comDate = parseBrDate(s.lastDatePrior);
    const factor = parseBrNumber(s.factor);
    const multiplier = factor === null ? null : multiplierFromB3(s.label, factor);
    if (!ticker || !comDate || multiplier === null) continue;
    const kind = s.label.toUpperCase().startsWith("BONIFICA") ? "BONIFICACAO" : s.label.toUpperCase();
    splitRows.push({ ticker, kind, comDate, multiplier, source: B3_PROVENTOS_SOURCE, fetchedAt });
  }
  const uniqueSplits = [...new Map(splitRows.map((s) => [`${s.ticker}|${s.kind}|${s.comDate.getTime()}`, s])).values()];
  await prisma.$transaction([prisma.split.deleteMany({ where: { ticker: { in: tickers } } }), prisma.split.createMany({ data: uniqueSplits })]);

  return { dividends: rows.length, splits: uniqueSplits.length, unmatched: [...unmatched] };
}

/** Fallback: proventos pelo Yahoo, só para emissores sem nenhum provento já carregado da B3. */
async function yahooFallback(issuer: string): Promise<number> {
  const assets = await prisma.asset.findMany({ where: { companyCode: issuer, active: true }, select: { ticker: true } });
  const tickers = assets.map((a) => a.ticker);
  const already = await prisma.dividend.count({ where: { ticker: { in: tickers }, source: B3_PROVENTOS_SOURCE } });
  if (already > 0 || tickers.length === 0) return 0;
  const rows: DivRow[] = [];
  for (const ticker of tickers) {
    for (const d of await fetchYahooDividends(ticker)) {
      rows.push({ ticker, type: "OUTRO", comDate: prevBusinessDay(d.exDate), approvedOn: null, paymentDate: null, value: d.amount, relatedTo: null, source: YAHOO_SOURCE });
    }
  }
  // Valores do Yahoo já vêm ajustados por desdobramento: não combinar com desdobramentos da B3.
  await prisma.split.deleteMany({ where: { ticker: { in: tickers } } });
  await replaceDividends(tickers, rows, YAHOO_SOURCE);
  return rows.length;
}

export async function ingestCompanies(log: Log, only?: string[]) {
  return run("weekly", "companies", log, async () => {
    const issuers = only?.length
      ? only
      : [...new Set((await prisma.asset.findMany({ where: { active: true }, select: { companyCode: true } })).map((a) => a.companyCode))].sort();
    let ok = 0;
    let dividends = 0;
    const failures: string[] = [];
    const yahoo: string[] = [];
    const unmatched: string[] = [];
    let done = 0;
    await mapLimit(issuers, 4, async (issuer) => {
      try {
        const r = await ingestIssuer(issuer);
        ok++;
        dividends += r.dividends;
        if (r.unmatched.length) unmatched.push(`${issuer}:${r.unmatched.join("/")}`);
      } catch (e) {
        failures.push(`${issuer}: ${e instanceof Error ? e.message : String(e)}`);
        try {
          const n = await yahooFallback(issuer);
          if (n) yahoo.push(`${issuer} (${n})`);
        } catch {
          /* fallback também falhou; fica registrado em failures */
        }
      }
      if (++done % 25 === 0) log(`  … ${done}/${issuers.length} emissores`);
    });
    return { issuers: issuers.length, ok, dividends, yahoo, unmatched, failures };
  });
}

function groupByCompany(set: StatementSet): Map<number, StatementSet> {
  const m = new Map<number, StatementSet>();
  const get = (cd: number) => {
    let x = m.get(cd);
    if (!x) m.set(cd, (x = { dre: [], bpa: [], bpp: [], dfc: [] }));
    return x;
  };
  for (const k of ["dre", "bpa", "bpp", "dfc"] as const) for (const r of set[k] as CvmRow[]) get(r.cdCvm)[k].push(r);
  return m;
}

/** Fundamentos (CVM): exercícios dos últimos 6 anos (DFP) e 12 meses até o último ITR. */
export async function ingestFinancials(log: Log) {
  return run("weekly", "financials", log, async () => {
    const companies = await prisma.company.findMany({
      where: { codeCvm: { not: null }, assets: { some: { active: true } } },
      select: { code: true, codeCvm: true },
    });
    const codeByCvm = new Map(companies.map((c) => [Number(c.codeCvm), c.code]));
    const wanted = new Set(codeByCvm.keys());
    const year = todaySP().getUTCFullYear();

    // Exercícios: o arquivo mais recente que traz um ano prevalece (reapresentações).
    const annual = new Map<number, Map<number, ExtractedPeriod & { end: string }>>();
    const filesRead: string[] = [];
    for (let y = year - 6; y <= year; y++) {
      const set = await loadCvmYear("DFP", y, wanted, year);
      if (!set) continue;
      filesRead.push(`DFP ${y}`);
      for (const [cd, cs] of groupByCompany(set)) {
        const end = latestPeriodEnd(cs.dre);
        if (!end) continue;
        const m = annual.get(cd) ?? new Map();
        m.set(Number(end.slice(0, 4)), { ...extractPeriod(cs, "ÚLTIMO", end), end });
        annual.set(cd, m);
      }
    }

    // ITR mais recente de cada companhia (ano corrente ou anterior).
    const itr = new Map<number, { end: string; cs: StatementSet }>();
    for (const y of [year - 1, year]) {
      const set = await loadCvmYear("ITR", y, wanted, year);
      if (!set) continue;
      filesRead.push(`ITR ${y}`);
      for (const [cd, cs] of groupByCompany(set)) {
        const end = latestPeriodEnd(cs.dre);
        if (end && (!itr.get(cd) || itr.get(cd)!.end < end)) itr.set(cd, { end, cs });
      }
    }

    const fetchedAt = new Date();
    const rows: { companyCode: string; kind: string; periodEnd: Date; netIncome: number | null; ebit: number | null; da: number | null; equity: number | null; grossDebt: number | null; cash: number | null; statement: string; source: string; fetchedAt: Date }[] = [];
    const financialFormat = new Map<string, boolean>();
    let withTtm = 0;
    for (const [cd, code] of codeByCvm) {
      const years = annual.get(cd);
      if (years) {
        for (const [, p] of years) {
          rows.push({ companyCode: code, kind: "ANNUAL", periodEnd: new Date(`${p.end}T00:00:00Z`), netIncome: p.netIncome, ebit: p.ebit, da: p.da, equity: p.equity, grossDebt: p.grossDebt, cash: p.cash, statement: "DFP", source: CVM_SOURCE, fetchedAt });
          financialFormat.set(code, p.financialFormat);
        }
      }
      const lastAnnual = years ? [...years.values()].sort((a, b) => b.end.localeCompare(a.end))[0] : undefined;
      const q = itr.get(cd);
      if (q && (!lastAnnual || q.end > lastAnnual.end)) {
        const ytd = extractPeriod(q.cs, "ÚLTIMO", q.end);
        const prevEnd = `${Number(q.end.slice(0, 4)) - 1}${q.end.slice(4)}`;
        const ytdPrev = extractPeriod(q.cs, "PENÚLTIMO", prevEnd);
        const base = years?.get(Number(q.end.slice(0, 4)) - 1) ?? null;
        rows.push({
          companyCode: code,
          kind: "TTM",
          periodEnd: new Date(`${q.end}T00:00:00Z`),
          netIncome: ttm(base?.netIncome ?? null, ytd.netIncome, ytdPrev.netIncome),
          ebit: ttm(base?.ebit ?? null, ytd.ebit, ytdPrev.ebit),
          da: ttm(base?.da ?? null, ytd.da, ytdPrev.da),
          equity: ytd.equity,
          grossDebt: ytd.grossDebt,
          cash: ytd.cash,
          statement: "ITR",
          source: CVM_SOURCE,
          fetchedAt,
        });
        financialFormat.set(code, ytd.financialFormat);
        withTtm++;
      } else if (lastAnnual) {
        rows.push({ companyCode: code, kind: "TTM", periodEnd: new Date(`${lastAnnual.end}T00:00:00Z`), netIncome: lastAnnual.netIncome, ebit: lastAnnual.ebit, da: lastAnnual.da, equity: lastAnnual.equity, grossDebt: lastAnnual.grossDebt, cash: lastAnnual.cash, statement: "DFP", source: CVM_SOURCE, fetchedAt });
      }
    }
    await prisma.$transaction(async (tx) => {
      await tx.financialPeriod.deleteMany({ where: { companyCode: { in: [...codeByCvm.values()] } } });
      await tx.financialPeriod.createMany({ data: rows });
      for (const [code, f] of financialFormat) await tx.company.update({ where: { code }, data: { financialFormat: f } });
    }, { timeout: 120_000 });
    const without = [...codeByCvm.values()].filter((c) => !rows.some((r) => r.companyCode === c));
    return { companies: codeByCvm.size, periods: rows.length, comTtmDoItr: withTtm, arquivos: filesRead, semDemonstracoes: without };
  });
}

export async function ingestSnapshots(log: Log) {
  return run("any", "snapshots", log, () => recomputeSnapshots({ alerts: true }));
}
