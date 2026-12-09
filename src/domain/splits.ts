import type { SplitEvent } from "./types";

/**
 * Converte o fator publicado pela B3 em multiplicador de ações.
 * - DESDOBRAMENTO e BONIFICACAO: fator em % de ações adicionais (300 = 1 vira 4; 5 = +5%).
 * - GRUPAMENTO: fator já é o multiplicador (0,1 = 10 viram 1).
 */
export function multiplierFromB3(label: string, factor: number): number | null {
  if (!Number.isFinite(factor) || factor <= 0) return null;
  const l = label.toUpperCase();
  if (l.startsWith("DESDOBRAMENTO") || l.startsWith("BONIFICA")) return 1 + factor / 100;
  if (l.startsWith("GRUPAMENTO")) return factor;
  return null;
}

/**
 * Fator acumulado para levar um valor da data `date` para a base de ações atual:
 * produto dos multiplicadores de todos os eventos cuja data-com é >= `date`
 * (na própria data-com o papel ainda negocia na base antiga).
 */
export function cumulativeMultiplier(date: Date, splits: SplitEvent[]): number {
  let f = 1;
  for (const s of splits) if (s.comDate.getTime() >= date.getTime()) f *= s.multiplier;
  return f;
}

/** Ajusta um valor por ação (provento ou preço) da data `date` para a base atual. */
export function adjustPerShare(value: number, date: Date, splits: SplitEvent[]): number {
  return value / cumulativeMultiplier(date, splits);
}
