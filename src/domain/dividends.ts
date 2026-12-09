import { addYears } from "./dates";
import { adjustPerShare } from "./splits";
import type { AdjustedDividend, DividendEvent, SplitEvent } from "./types";

export interface ExtraordinaryOptions {
  /**
   * Um pagamento é extraordinário quando, sozinho, supera `factor` × o total anual típico
   * (mediana dos totais dos anos vizinhos). Padrão 1,5.
   */
  factor?: number;
  /** Anos para cada lado usados como vizinhos. Padrão 3. */
  windowYears?: number;
  /** Mínimo de anos vizinhos para decidir automaticamente. Padrão 2. */
  minPeers?: number;
}

export function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Ajusta proventos por desdobramentos/grupamentos e marca extraordinários.
 * Proventos com a mesma data-com (ex.: dividendo + JCP) são avaliados juntos, como uma distribuição.
 * Comparar com o total ANUAL (e não com outros pagamentos) evita marcar o complemento anual de
 * empresas que concentram o pagamento em uma data.
 * Uma decisão manual (`extraordinaryManual`) sempre prevalece sobre a automática.
 */
export function adjustDividends(
  events: DividendEvent[],
  splits: SplitEvent[],
  opts: ExtraordinaryOptions = {},
): AdjustedDividend[] {
  const factor = opts.factor ?? 1.5;
  const windowYears = opts.windowYears ?? 3;
  const minPeers = opts.minPeers ?? 2;

  const adjusted = events
    .map((e) => ({ ...e, adjustedValue: adjustPerShare(e.value, e.comDate, splits), extraordinary: false }))
    .sort((a, b) => a.comDate.getTime() - b.comDate.getTime());

  const byDate = new Map<number, number>();
  const byYear = new Map<number, number>();
  for (const e of adjusted) {
    const t = e.comDate.getTime();
    const y = e.comDate.getUTCFullYear();
    byDate.set(t, (byDate.get(t) ?? 0) + e.adjustedValue);
    byYear.set(y, (byYear.get(y) ?? 0) + e.adjustedValue);
  }
  const years = [...byYear.keys()];
  const firstYear = Math.min(...years);
  const lastYear = Math.max(...years);

  const autoFlag = new Map<number, boolean>();
  for (const [t, value] of byDate) {
    const y = new Date(t).getUTCFullYear();
    const peers: number[] = [];
    for (let p = Math.max(firstYear, y - windowYears); p <= Math.min(lastYear, y + windowYears); p++) {
      if (p !== y) peers.push(byYear.get(p) ?? 0); // anos sem provento contam como zero
    }
    const med = peers.length >= minPeers ? median(peers) : null;
    autoFlag.set(t, med !== null && med > 0 && value > factor * med);
  }

  for (const e of adjusted) {
    e.extraordinary = e.extraordinaryManual ?? autoFlag.get(e.comDate.getTime()) ?? false;
  }
  return adjusted;
}

/** Soma dos proventos com data-com em (from, to]. */
export function sumBetween(
  events: AdjustedDividend[],
  from: Date,
  to: Date,
  excludeExtraordinary = false,
): number {
  let s = 0;
  for (const e of events) {
    if (excludeExtraordinary && e.extraordinary) continue;
    const t = e.comDate.getTime();
    if (t > from.getTime() && t <= to.getTime()) s += e.adjustedValue;
  }
  return s;
}

/** Proventos por ação dos últimos 12 meses (data-com em (ref − 1 ano, ref]). Inclui extraordinários. */
export function dividends12m(events: AdjustedDividend[], ref: Date): number {
  return sumBetween(events, addYears(ref, -1), ref);
}

export interface AverageDividendResult {
  /** Provento médio anual por ação (null se não houver histórico algum). */
  value: number | null;
  /** Quantas das N janelas de 12 meses tiveram algum provento. */
  yearsWithPayment: number;
  /** true quando o histórico conhecido começa depois do início da janela de N anos. */
  shortHistory: boolean;
  excludedExtraordinary: number;
}

/**
 * Provento médio anual dos últimos N anos: soma dos proventos com data-com em (ref − N anos, ref] ÷ N.
 * Usa janelas móveis de 12 meses terminando em `ref`, para não depender de ano-calendário incompleto.
 * `historyStart` é a primeira data com dados do papel (cotação ou provento); se for posterior ao
 * início da janela, o resultado é marcado como histórico curto (a divisão continua por N, conservador).
 */
export function averageAnnualDividend(
  events: AdjustedDividend[],
  ref: Date,
  years: number,
  excludeExtraordinary: boolean,
  historyStart: Date | null,
): AverageDividendResult {
  if (years <= 0) throw new Error("N anos deve ser positivo");
  const start = addYears(ref, -years);
  const shortHistory = historyStart === null || historyStart.getTime() > start.getTime();
  if (historyStart === null) {
    return { value: null, yearsWithPayment: 0, shortHistory, excludedExtraordinary: 0 };
  }
  let yearsWithPayment = 0;
  for (let k = 0; k < years; k++) {
    const to = addYears(ref, -k);
    const from = addYears(ref, -(k + 1));
    if (sumBetween(events, from, to, excludeExtraordinary) > 0) yearsWithPayment++;
  }
  const excludedExtraordinary = excludeExtraordinary
    ? events.filter((e) => e.extraordinary && e.comDate > start && e.comDate <= ref).length
    : 0;
  return {
    value: sumBetween(events, start, ref, excludeExtraordinary) / years,
    yearsWithPayment,
    shortHistory,
    excludedExtraordinary,
  };
}

/**
 * DY médio de N anos-calendário completos (anteriores a `refYear`):
 * média de (proventos com data-com no ano ÷ preço de fechamento do último pregão do ano).
 * `yearEndPrices` deve estar na mesma base de ações dos proventos (ajustada).
 * Anos sem preço são ignorados; retorna null se nenhum ano tiver preço.
 */
export function averageDividendYield(
  events: AdjustedDividend[],
  yearEndPrices: Map<number, number>,
  refYear: number,
  years: number,
  excludeExtraordinary: boolean,
): { value: number | null; yearsUsed: number } {
  const yields: number[] = [];
  for (let y = refYear - years; y < refYear; y++) {
    const price = yearEndPrices.get(y);
    if (!price || price <= 0) continue;
    const from = new Date(Date.UTC(y - 1, 11, 31));
    const to = new Date(Date.UTC(y, 11, 31));
    yields.push(sumBetween(events, from, to, excludeExtraordinary) / price);
  }
  if (yields.length === 0) return { value: null, yearsUsed: 0 };
  return { value: yields.reduce((a, b) => a + b, 0) / yields.length, yearsUsed: yields.length };
}
