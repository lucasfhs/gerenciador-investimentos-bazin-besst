/** Indicadores de saúde financeira e consistência de dividendos. Funções puras. */
import type { AdjustedDividend } from "./types";

const pos = (x: number | null | undefined): x is number => x !== null && x !== undefined && Number.isFinite(x) && x > 0;
const num = (x: number | null | undefined): x is number => x !== null && x !== undefined && Number.isFinite(x);

export interface ClassPrice {
  shares: number | null;
  price: number | null;
}

/**
 * Valor de mercado = Σ ações da classe × cotação da classe.
 * Se uma classe não tiver cotação própria, usa a da outra classe (aproximação, sinalizada).
 */
export function marketCap(on: ClassPrice, pn: ClassPrice): { value: number | null; approximated: boolean } {
  const pOn = on.price ?? pn.price;
  const pPn = pn.price ?? on.price;
  const parts: number[] = [];
  let approximated = false;
  if (pos(on.shares)) {
    if (!pos(pOn)) return { value: null, approximated };
    if (on.price === null) approximated = true;
    parts.push(on.shares * pOn);
  }
  if (pos(pn.shares)) {
    if (!pos(pPn)) return { value: null, approximated };
    if (pn.price === null) approximated = true;
    parts.push(pn.shares * pPn);
  }
  if (!parts.length) return { value: null, approximated };
  return { value: parts.reduce((a, b) => a + b, 0), approximated };
}

/** P/L. Com lucro negativo devolve o valor negativo (informativo); lucro zero ou ausente dá null. */
export function priceEarnings(mcap: number | null, netIncome: number | null): number | null {
  if (!pos(mcap) || !num(netIncome) || netIncome === 0) return null;
  return mcap / netIncome;
}

/** P/VP; PL negativo ou ausente dá null. */
export function priceToBook(mcap: number | null, equity: number | null): number | null {
  if (!pos(mcap) || !pos(equity)) return null;
  return mcap / equity;
}

/** ROE = lucro ÷ PL (PL precisa ser positivo). */
export function returnOnEquity(netIncome: number | null, equity: number | null): number | null {
  if (!num(netIncome) || !pos(equity)) return null;
  return netIncome / equity;
}

/** Payout = proventos pagos aos acionistas (12m) ÷ lucro (12m). Lucro ≤ 0 dá null. */
export function payoutRatio(totalDividends: number | null, netIncome: number | null): number | null {
  if (!num(totalDividends) || !pos(netIncome)) return null;
  return totalDividends / netIncome;
}

/** Dívida líquida ÷ EBITDA. EBITDA ≤ 0 ou dados ausentes dão null. */
export function netDebtToEbitda(grossDebt: number | null, cash: number | null, ebit: number | null, da: number | null): number | null {
  if (!num(grossDebt) || !num(ebit)) return null;
  const ebitda = ebit + (da ?? 0);
  if (!(ebitda > 0)) return null;
  return (grossDebt - (cash ?? 0)) / ebitda;
}

/** Dívida líquida ÷ PL (bancos e seguradoras). null se o balanço não tiver dívida financeira separada. */
export function netDebtToEquity(grossDebt: number | null, cash: number | null, equity: number | null): number | null {
  if (!num(grossDebt) || !pos(equity)) return null;
  return (grossDebt - (cash ?? 0)) / equity;
}

/** Crescimento anual composto do lucro entre dois exercícios (os dois precisam ser positivos). */
export function cagr(first: number | null, last: number | null, years: number): number | null {
  if (!pos(first) || !pos(last) || years <= 0) return null;
  return (last / first) ** (1 / years) - 1;
}

export type Regularity = "MENSAL" | "TRIMESTRAL" | "SEMESTRAL" | "ANUAL" | "IRREGULAR";

export interface Consistency {
  /** Anos, entre os 10 anos-calendário completos anteriores a refYear, com algum provento. */
  yearsPaid10: number;
  /** Ano mais recente (últimos 5 completos) em que o total caiu mais de 25% sobre o ano anterior. */
  cutYear: number | null;
  regularity: Regularity;
}

/**
 * Consistência dos proventos (valores ajustados por desdobramento).
 * Extraordinários podem ser excluídos para não criar "cortes" artificiais no ano seguinte.
 */
export function dividendConsistency(events: AdjustedDividend[], refYear: number, excludeExtraordinary: boolean, cutThreshold = 0.25): Consistency {
  const totals = new Map<number, number>();
  const dates = new Map<number, Set<number>>();
  for (const e of events) {
    if (excludeExtraordinary && e.extraordinary) continue;
    const y = e.comDate.getUTCFullYear();
    totals.set(y, (totals.get(y) ?? 0) + e.adjustedValue);
    const s = dates.get(y) ?? new Set<number>();
    s.add(e.comDate.getTime());
    dates.set(y, s);
  }
  let yearsPaid10 = 0;
  for (let y = refYear - 10; y < refYear; y++) if ((totals.get(y) ?? 0) > 0) yearsPaid10++;

  let cutYear: number | null = null;
  for (let y = refYear - 1; y >= refYear - 5 && cutYear === null; y--) {
    const prev = totals.get(y - 1) ?? 0;
    const cur = totals.get(y) ?? 0;
    if (prev > 0 && cur < prev * (1 - cutThreshold)) cutYear = y;
  }

  const counts: number[] = [];
  for (let y = refYear - 5; y < refYear; y++) {
    const n = dates.get(y)?.size ?? 0;
    if (n > 0) counts.push(n);
  }
  let regularity: Regularity = "IRREGULAR";
  if (counts.length >= 3) {
    const sorted = [...counts].sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)];
    regularity = med >= 10 ? "MENSAL" : med >= 4 ? "TRIMESTRAL" : med >= 2 ? "SEMESTRAL" : "ANUAL";
  }
  return { yearsPaid10, cutYear, regularity };
}
