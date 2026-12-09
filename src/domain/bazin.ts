import type { Signal } from "./types";

/** Preço-teto de Bazin: provento médio anual por ação ÷ yield mínimo. */
export function ceilingPrice(avgAnnualDividend: number | null, minYield: number): number | null {
  if (avgAnnualDividend === null || !Number.isFinite(avgAnnualDividend) || avgAnnualDividend < 0) return null;
  if (!(minYield > 0)) return null;
  return avgAnnualDividend / minYield;
}

/** Margem até o teto: preço-teto ÷ cotação − 1 (positiva = cotação abaixo do teto). */
export function marginToCeiling(ceiling: number | null, price: number | null): number | null {
  if (ceiling === null || price === null || !(price > 0)) return null;
  return ceiling / price - 1;
}

/**
 * Sinal de compra:
 * - ABAIXO: cotação ≤ teto;
 * - PERTO: cotação até `nearThreshold` acima do teto (padrão 5%);
 * - ACIMA: demais casos.
 */
export function signalFor(price: number | null, ceiling: number | null, nearThreshold = 0.05): Signal | null {
  if (price === null || ceiling === null || !(price > 0)) return null;
  if (price <= ceiling) return "ABAIXO";
  if (price <= ceiling * (1 + nearThreshold)) return "PERTO";
  return "ACIMA";
}

/** Dividend yield: proventos ÷ cotação. */
export function dividendYield(dividends: number | null, price: number | null): number | null {
  if (dividends === null || price === null || !(price > 0)) return null;
  return dividends / price;
}

/** Yield mínimo efetivo: o do setor, se configurado, senão o global. */
export function resolveMinYield(
  globalMinYield: number,
  sectorYields: Record<string, number>,
  sector: string | null | undefined,
): number {
  if (sector && sectorYields[sector] && sectorYields[sector] > 0) return sectorYields[sector];
  return globalMinYield;
}
