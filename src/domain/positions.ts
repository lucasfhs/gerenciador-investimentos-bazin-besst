/**
 * Posições, preço médio, proventos recebidos e renda. Funções puras.
 * Tudo é convertido para a base de ações ATUAL (após desdobramentos/grupamentos), assim
 * quantidade × provento ajustado = valor efetivamente recebido na época.
 */
import { cumulativeMultiplier } from "./splits";
import type { AdjustedDividend, DividendType, SplitEvent } from "./types";

export type Side = "COMPRA" | "VENDA";

export interface Trade {
  date: Date; // pregão
  ticker: string;
  side: Side;
  quantity: number;
  price: number;
  fees: number;
}

export interface Position {
  ticker: string;
  /** Quantidade atual (base de ações atual). */
  quantity: number;
  /** Preço médio de compra com custos, na base atual. */
  avgPrice: number;
  /** Custo da posição atual (quantidade × preço médio). */
  cost: number;
  /** Lucro/prejuízo realizado nas vendas (método do preço médio). */
  realized: number;
  firstDate: Date | null;
}

/** Fator para converter uma operação antiga para a base atual. */
const factorAt = (date: Date, splits: SplitEvent[]) => cumulativeMultiplier(date, splits);

/**
 * Preço médio pelo método brasileiro: compras somam custo (inclui taxas); vendas baixam pelo preço
 * médio e não alteram o preço médio. Venda acima da posição é erro de dado: lança exceção.
 */
export function computePosition(ticker: string, trades: Trade[], splits: SplitEvent[]): Position {
  const sorted = trades.filter((t) => t.ticker === ticker).sort((a, b) => a.date.getTime() - b.date.getTime() || (a.side === "COMPRA" ? -1 : 1));
  let qty = 0;
  let cost = 0;
  let realized = 0;
  let firstDate: Date | null = null;
  for (const t of sorted) {
    const f = factorAt(t.date, splits);
    const q = t.quantity * f;
    if (t.side === "COMPRA") {
      qty += q;
      cost += t.quantity * t.price + t.fees;
      firstDate ??= t.date;
    } else {
      if (q > qty + 1e-9) throw new Error(`${ticker}: venda de ${t.quantity} em ${t.date.toISOString().slice(0, 10)} maior que a posição`);
      const avg = qty > 0 ? cost / qty : 0;
      realized += t.quantity * t.price - t.fees - avg * q;
      cost -= avg * q;
      qty -= q;
      if (qty < 1e-9) {
        qty = 0;
        cost = 0;
      }
    }
  }
  return { ticker, quantity: qty, avgPrice: qty > 0 ? cost / qty : 0, cost, realized, firstDate };
}

/** Quantidade (base atual) mantida ao fim do dia `date`. Compra na data-com dá direito ao provento. */
export function quantityAt(ticker: string, trades: Trade[], splits: SplitEvent[], date: Date): number {
  let q = 0;
  for (const t of trades) {
    if (t.ticker !== ticker || t.date.getTime() > date.getTime()) continue;
    q += (t.side === "COMPRA" ? 1 : -1) * t.quantity * factorAt(t.date, splits);
  }
  return Math.max(0, q);
}

/** Alíquotas de IR por tipo de provento (configuráveis pelo usuário; nada fixo no código). */
export type TaxRates = Partial<Record<DividendType, number>>;

export interface ReceivedDividend {
  ticker: string;
  type: DividendType;
  comDate: Date;
  /** Data de pagamento; se a fonte não informou, usa a data-com e marca `estimatedPayment`. */
  payDate: Date;
  estimatedPayment: boolean;
  quantity: number;
  gross: number;
  tax: number;
  net: number;
  extraordinary: boolean;
}

/** Proventos a que a posição teve direito (data-com com ações em carteira). */
export function receivedDividends(
  ticker: string,
  trades: Trade[],
  splits: SplitEvent[],
  events: (AdjustedDividend & { paymentDate?: Date | null })[],
  taxes: TaxRates,
): ReceivedDividend[] {
  const out: ReceivedDividend[] = [];
  for (const e of events) {
    const q = quantityAt(ticker, trades, splits, e.comDate);
    if (q <= 0) continue;
    const gross = q * e.adjustedValue;
    const rate = taxes[e.type] ?? 0;
    out.push({
      ticker,
      type: e.type,
      comDate: e.comDate,
      payDate: e.paymentDate ?? e.comDate,
      estimatedPayment: !e.paymentDate,
      quantity: q,
      gross,
      tax: gross * rate,
      net: gross * (1 - rate),
      extraordinary: e.extraordinary,
    });
  }
  return out;
}

const monthKey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

export function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

export interface MonthIncome {
  month: string; // aaaa-mm
  received: number; // líquido, já pago
  declared: number; // líquido, anunciado e ainda não pago
  estimated: number; // líquido, estimado pelo mesmo mês do ano anterior
}

/**
 * Renda mensal: histórico (pagos até `today`) dos últimos `back` meses e projeção dos próximos `ahead`.
 * `received` deve vir de `receivedDividends` (inclui anúncios com data-com futura, calculados com a posição atual).
 * Projeção = proventos já declarados (pagamento futuro) +
 * estimativa por papel e mês: o que a posição ATUAL receberia se a empresa repetisse o pagamento
 * do mesmo mês do ano anterior (extraordinários fora). Papel com provento declarado no mês não recebe estimativa.
 */
export function monthlyIncome(
  received: ReceivedDividend[],
  positions: Map<string, number>,
  eventsByTicker: Map<string, (AdjustedDividend & { paymentDate?: Date | null })[]>,
  taxes: TaxRates,
  today: Date,
  back = 12,
  ahead = 12,
): MonthIncome[] {
  const thisMonth = monthKey(today);
  const months = new Map<string, MonthIncome>();
  for (let i = -back; i <= ahead; i++) {
    const m = addMonths(thisMonth, i);
    months.set(m, { month: m, received: 0, declared: 0, estimated: 0 });
  }
  const declaredKeys = new Set<string>();
  for (const r of received) {
    const m = months.get(monthKey(r.payDate));
    if (r.payDate.getTime() <= today.getTime()) {
      if (m) m.received += r.net;
    } else {
      declaredKeys.add(`${r.ticker}|${monthKey(r.payDate)}`);
      if (m) m.declared += r.net;
    }
  }
  // Estimativa: pagamentos recorrentes dos últimos 12 meses, um ano à frente.
  const oneYearAgo = new Date(today.getTime() - 365 * 86_400_000);
  for (const [ticker, evs] of eventsByTicker) {
    const q = positions.get(ticker) ?? 0;
    if (q <= 0) continue;
    for (const e of evs) {
      if (e.extraordinary) continue;
      const pay = e.paymentDate ?? e.comDate;
      if (pay.getTime() <= oneYearAgo.getTime() || pay.getTime() > today.getTime()) continue;
      const target = addMonths(monthKey(pay), 12);
      if (declaredKeys.has(`${ticker}|${target}`)) continue;
      const m = months.get(target);
      // Mês corrente: só conta o que já foi pago ou declarado.
      if (m && target > thisMonth) m.estimated += q * e.adjustedValue * (1 - (taxes[e.type] ?? 0));
    }
  }
  return [...months.values()];
}

/** Yield on cost: proventos por ação (12m, base atual) ÷ preço médio. */
export function yieldOnCost(dividends12mPerShare: number | null, avgPrice: number): number | null {
  if (dividends12mPerShare === null || !(avgPrice > 0)) return null;
  return dividends12mPerShare / avgPrice;
}
