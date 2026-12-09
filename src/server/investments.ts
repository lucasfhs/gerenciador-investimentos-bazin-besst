/** Leitura de "Meus investimentos": posições, proventos recebidos e renda. Só banco local. */
import { prisma } from "@/lib/db";
import { adjustDividends, dividends12m } from "@/domain/dividends";
import { computePosition, monthlyIncome, receivedDividends, yieldOnCost, type MonthIncome, type ReceivedDividend, type TaxRates, type Trade } from "@/domain/positions";
import { INCOME_TYPES, type DividendType, type SplitEvent } from "@/domain/types";
import { todaySP } from "@/domain/dates";
import { parseJson } from "./metrics";
import type { ProfileSummary } from "./queries";

export const DEFAULT_TAX: TaxRates = { DIVIDENDO: 0, JCP: 0, RENDIMENTO: 0, OUTRO: 0 };

/** Alíquotas definidas pelo usuário em Configurações. Sem configuração = 0% (renda bruta) e a tela avisa. */
export async function getTaxRates(): Promise<{ rates: TaxRates; configured: boolean }> {
  const s = await prisma.setting.findUnique({ where: { key: "taxRates" } });
  if (!s) return { rates: DEFAULT_TAX, configured: false };
  return { rates: { ...DEFAULT_TAX, ...parseJson<TaxRates>(s.value, {}) }, configured: true };
}

export interface TransactionRow {
  id: number;
  date: string;
  ticker: string;
  side: "COMPRA" | "VENDA";
  quantity: number;
  price: number;
  fees: number;
  note: string;
}

export interface PositionRow {
  ticker: string;
  company: string;
  sector: string | null;
  list: "CARTEIRA" | "RADAR" | null;
  quantity: number;
  avgPrice: number;
  cost: number;
  price: number | null;
  priceDate: string | null;
  marketValue: number | null;
  pnl: number | null;
  pnlPct: number | null;
  realized: number;
  /** Proventos líquidos recebidos (pagos) desde a primeira compra. */
  dividendsReceived: number;
  dividendsReceived12m: number;
  yieldOnCost: number | null;
  /** Peso no valor de mercado da carteira (só posições de ações da carteira perene). */
  weight: number | null;
  signal: "ABAIXO" | "PERTO" | "ACIMA" | null;
  ceilingPrice: number | null;
  error: string | null;
}

export interface Investments {
  transactions: TransactionRow[];
  positions: PositionRow[];
  months: MonthIncome[];
  received: (ReceivedDividend & { company: string })[];
  totals: {
    cost: number;
    marketValue: number;
    pnl: number;
    realized: number;
    dividends12m: number;
    dividendsAll: number;
    projected12m: number;
    /** Valor total das posições em ações da carteira perene (base dos pesos). */
    carteiraValue: number;
  };
  taxes: TaxRates;
  taxesConfigured: boolean;
  warnings: string[];
  today: string;
}

export async function getInvestments(profile: ProfileSummary): Promise<Investments> {
  const today = todaySP();
  const [txs, { rates, configured }] = await Promise.all([prisma.transaction.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }] }), getTaxRates()]);
  const tickers = [...new Set(txs.map((t) => t.ticker))];
  const [dividends, splits, snaps, assets, items] = await Promise.all([
    prisma.dividend.findMany({ where: { ticker: { in: tickers } } }),
    prisma.split.findMany({ where: { ticker: { in: tickers } } }),
    prisma.metricSnapshot.findMany({ where: { ticker: { in: tickers }, profileId: profile.id } }),
    prisma.asset.findMany({ where: { ticker: { in: tickers } }, include: { company: true } }),
    prisma.portfolioItem.findMany({ select: { ticker: true, list: true } }),
  ]);
  const snapBy = new Map(snaps.map((s) => [s.ticker, s]));
  const assetBy = new Map(assets.map((a) => [a.ticker, a]));
  const listBy = new Map(items.map((i) => [i.ticker, i.list as "CARTEIRA" | "RADAR"]));
  const trades: Trade[] = txs.map((t) => ({ date: t.date, ticker: t.ticker, side: t.side as Trade["side"], quantity: t.quantity, price: t.price, fees: t.fees }));
  const warnings: string[] = [];

  const positions: PositionRow[] = [];
  const allReceived: (ReceivedDividend & { company: string })[] = [];
  const eventsByTicker = new Map<string, ReturnType<typeof adjustDividends>>();
  const qtyBy = new Map<string, number>();
  const oneYearAgo = new Date(today.getTime() - 365 * 86_400_000);

  for (const ticker of tickers) {
    const asset = assetBy.get(ticker);
    const sp: SplitEvent[] = splits.filter((s) => s.ticker === ticker).map((s) => ({ comDate: s.comDate, multiplier: s.multiplier }));
    const evs = adjustDividends(
      dividends
        .filter((d) => d.ticker === ticker && INCOME_TYPES.has(d.type as DividendType))
        .map((d) => ({ type: d.type as DividendType, comDate: d.comDate, paymentDate: d.paymentDate, value: d.value, extraordinaryManual: d.extraordinaryManual })),
      sp,
      { factor: profile.extraordinaryFactor },
    );
    eventsByTicker.set(ticker, evs);
    const company = asset?.company?.name ?? asset?.shortName ?? ticker;
    let error: string | null = null;
    let pos = { quantity: 0, avgPrice: 0, cost: 0, realized: 0 };
    try {
      pos = computePosition(ticker, trades, sp);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      warnings.push(error);
    }
    if (!asset) warnings.push(`${ticker}: ticker sem cotação na base (confira o código)`);
    const rec = receivedDividends(ticker, trades, sp, evs, rates);
    allReceived.push(...rec.map((r) => ({ ...r, company })));
    const paid = rec.filter((r) => r.payDate.getTime() <= today.getTime());
    qtyBy.set(ticker, pos.quantity);
    const snap = snapBy.get(ticker);
    const price = snap?.price ?? null;
    const marketValue = price !== null ? pos.quantity * price : null;
    const d12 = dividends12m(evs, today);
    positions.push({
      ticker,
      company,
      sector: asset?.company?.sectorManual ?? asset?.company?.sector ?? null,
      list: listBy.get(ticker) ?? null,
      quantity: pos.quantity,
      avgPrice: pos.avgPrice,
      cost: pos.cost,
      price,
      priceDate: snap?.priceDate?.toISOString() ?? null,
      marketValue,
      pnl: marketValue !== null ? marketValue - pos.cost : null,
      pnlPct: marketValue !== null && pos.cost > 0 ? marketValue / pos.cost - 1 : null,
      realized: pos.realized,
      dividendsReceived: paid.reduce((a, r) => a + r.net, 0),
      dividendsReceived12m: paid.filter((r) => r.payDate.getTime() > oneYearAgo.getTime()).reduce((a, r) => a + r.net, 0),
      yieldOnCost: pos.quantity > 0 ? yieldOnCost(d12, pos.avgPrice) : null,
      weight: null,
      signal: (snap?.signal as PositionRow["signal"]) ?? null,
      ceilingPrice: snap?.ceilingPrice ?? null,
      error,
    });
  }

  const open = positions.filter((p) => p.quantity > 0);
  const carteiraValue = open.filter((p) => p.list === "CARTEIRA").reduce((a, p) => a + (p.marketValue ?? 0), 0);
  for (const p of open) if (p.list === "CARTEIRA" && p.marketValue !== null && carteiraValue > 0) p.weight = p.marketValue / carteiraValue;
  const outside = open.filter((p) => p.list !== "CARTEIRA").map((p) => p.ticker);
  if (outside.length) warnings.push(`Posições fora da carteira perene (não entram nos pesos nem no aporte): ${outside.join(", ")}`);

  const months = monthlyIncome(allReceived, qtyBy, eventsByTicker, rates, today);
  const thisMonth = today.toISOString().slice(0, 7);
  const projected12m = months.filter((m) => m.month > thisMonth).reduce((a, m) => a + m.declared + m.estimated, 0);
  const paidAll = allReceived.filter((r) => r.payDate.getTime() <= today.getTime());

  return {
    transactions: txs.map((t) => ({ id: t.id, date: t.date.toISOString(), ticker: t.ticker, side: t.side as "COMPRA" | "VENDA", quantity: t.quantity, price: t.price, fees: t.fees, note: t.note })),
    positions: positions.sort((a, b) => (b.marketValue ?? 0) - (a.marketValue ?? 0) || a.ticker.localeCompare(b.ticker)),
    months,
    received: allReceived.sort((a, b) => b.payDate.getTime() - a.payDate.getTime()),
    totals: {
      cost: open.reduce((a, p) => a + p.cost, 0),
      marketValue: open.reduce((a, p) => a + (p.marketValue ?? 0), 0),
      pnl: open.reduce((a, p) => a + (p.pnl ?? 0), 0),
      realized: positions.reduce((a, p) => a + p.realized, 0),
      dividends12m: paidAll.filter((r) => r.payDate.getTime() > oneYearAgo.getTime()).reduce((a, r) => a + r.net, 0),
      dividendsAll: paidAll.reduce((a, r) => a + r.net, 0),
      projected12m,
      carteiraValue,
    },
    taxes: rates,
    taxesConfigured: configured,
    warnings,
    today: today.toISOString(),
  };
}

/** Peso atual por ticker (para a tela Carteira). null quando não há posições registradas. */
export async function getCurrentWeights(profile: ProfileSummary): Promise<{ byTicker: Map<string, number>; hasPositions: boolean }> {
  const count = await prisma.transaction.count();
  if (count === 0) return { byTicker: new Map(), hasPositions: false };
  const inv = await getInvestments(profile);
  const byTicker = new Map<string, number>();
  for (const p of inv.positions) if (p.weight !== null) byTicker.set(p.ticker, p.weight);
  return { byTicker, hasPositions: inv.positions.some((p) => p.quantity > 0) };
}
