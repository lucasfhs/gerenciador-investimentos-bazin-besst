/** Pesos-alvo da carteira perene: setor × divisão dentro do setor. */

export type SplitMode = "EQUAL" | "MANUAL";

export interface SectorTargetInput {
  sector: string;
  weight: number; // 0–1
  splitMode: SplitMode;
}

export interface ItemInput {
  ticker: string;
  sector: string;
  manualWeight: number | null; // 0–1 dentro do setor
}

export interface TargetResult {
  /** Peso-alvo de cada ação na carteira (0–1). null = setor sem peso-alvo definido. */
  byTicker: Map<string, number | null>;
  warnings: string[];
}

const EPS = 1e-6;

/**
 * Calcula o peso-alvo de cada ação.
 * - EQUAL: o peso do setor é dividido igualmente entre as ações do setor.
 * - MANUAL: cada ação usa seu peso manual (fração do setor); ações sem peso manual dividem igualmente
 *   o que sobrar. Se a soma passar de 100%, os pesos são normalizados e há aviso.
 */
export function targetWeights(sectors: SectorTargetInput[], items: ItemInput[]): TargetResult {
  const warnings: string[] = [];
  const byTicker = new Map<string, number | null>();
  const sectorMap = new Map(sectors.map((s) => [s.sector, s]));

  const total = sectors.reduce((a, s) => a + s.weight, 0);
  if (sectors.length && Math.abs(total - 1) > EPS) {
    warnings.push(`Pesos-alvo dos setores somam ${(total * 100).toFixed(1).replace(".", ",")}% (deveriam somar 100%)`);
  }

  const bySector = new Map<string, ItemInput[]>();
  for (const it of items) bySector.set(it.sector, [...(bySector.get(it.sector) ?? []), it]);

  for (const [sector, list] of bySector) {
    const target = sectorMap.get(sector);
    if (!target) {
      for (const it of list) byTicker.set(it.ticker, null);
      warnings.push(`Setor "${sector}" não tem peso-alvo definido`);
      continue;
    }
    if (target.splitMode === "EQUAL") {
      for (const it of list) byTicker.set(it.ticker, target.weight / list.length);
      continue;
    }
    const manual = list.filter((i) => i.manualWeight !== null && i.manualWeight >= 0);
    const auto = list.filter((i) => !(i.manualWeight !== null && i.manualWeight >= 0));
    let manualSum = manual.reduce((a, i) => a + (i.manualWeight ?? 0), 0);
    let scale = 1;
    if (manualSum > 1 + EPS) {
      warnings.push(`Pesos manuais em "${sector}" somam ${(manualSum * 100).toFixed(1).replace(".", ",")}%: normalizados para 100%`);
      scale = 1 / manualSum;
      manualSum = 1;
    }
    const rest = Math.max(0, 1 - manualSum);
    if (auto.length === 0 && rest > EPS) {
      warnings.push(`Pesos manuais em "${sector}" somam ${(manualSum * 100).toFixed(1).replace(".", ",")}%: ${(rest * 100).toFixed(1).replace(".", ",")}% do setor fica sem destino`);
    }
    for (const it of manual) byTicker.set(it.ticker, target.weight * (it.manualWeight ?? 0) * scale);
    for (const it of auto) byTicker.set(it.ticker, auto.length ? (target.weight * rest) / auto.length : 0);
  }
  return { byTicker, warnings };
}
