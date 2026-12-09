/**
 * Sugestão de aporte. Função pura.
 * Regras:
 *  - só entram ações com sinal ABAIXO do teto e peso-alvo definido;
 *  - compra de 1 em 1 ação (mercado fracionário), sempre na de maior prioridade que ainda caiba no caixa;
 *  - prioridade = déficit relativo de peso × (1 + margem até o teto);
 *  - só compra uma ação se isso aproximar a posição do peso-alvo (com o patrimônio após o aporte), isto é,
 *    passa do alvo no máximo por meia ação; o que não couber vira sobra.
 */

export interface RebalanceCandidate {
  ticker: string;
  price: number | null;
  ceiling: number | null;
  margin: number | null;
  signal: "ABAIXO" | "PERTO" | "ACIMA" | null;
  /** Peso-alvo (fração do total da carteira). */
  targetWeight: number | null;
  /** Valor de mercado atual da posição. */
  currentValue: number;
}

export interface RebalanceLine {
  ticker: string;
  quantity: number;
  amount: number;
  price: number;
  targetWeight: number;
  weightBefore: number;
  weightAfter: number;
  margin: number;
}

export interface Exclusion {
  ticker: string;
  reason: string;
}

export interface RebalanceResult {
  cash: number;
  invested: number;
  leftover: number;
  totalBefore: number;
  totalAfter: number;
  lines: RebalanceLine[];
  excluded: Exclusion[];
}

export function suggestAporte(cash: number, candidates: RebalanceCandidate[]): RebalanceResult {
  const totalBefore = candidates.reduce((a, c) => a + c.currentValue, 0);
  const totalAfter = totalBefore + Math.max(0, cash);
  const excluded: Exclusion[] = [];
  const eligible: (RebalanceCandidate & { price: number; targetWeight: number; margin: number; bought: number })[] = [];
  for (const c of candidates) {
    if (c.price === null || !(c.price > 0)) excluded.push({ ticker: c.ticker, reason: "sem cotação" });
    else if (c.ceiling === null) excluded.push({ ticker: c.ticker, reason: "sem preço-teto" });
    else if (c.signal !== "ABAIXO") excluded.push({ ticker: c.ticker, reason: c.signal === "PERTO" ? "perto do teto, mas acima" : "acima do teto" });
    else if (c.targetWeight === null || !(c.targetWeight > 0)) excluded.push({ ticker: c.ticker, reason: "sem peso-alvo" });
    else eligible.push({ ...c, price: c.price, targetWeight: c.targetWeight, margin: c.margin ?? 0, bought: 0 });
  }

  let remaining = Math.max(0, cash);
  const value = (e: (typeof eligible)[number]) => e.currentValue + e.bought * e.price;
  // Limite de iterações por segurança (cada uma compra 1 ação).
  for (let guard = 0; guard < 1_000_000; guard++) {
    let best: (typeof eligible)[number] | null = null;
    let bestPriority = 0;
    for (const e of eligible) {
      if (e.price > remaining + 1e-9) continue;
      const goal = e.targetWeight * totalAfter;
      // Compra só se aproximar do alvo: |alvo − (v + p)| < |alvo − v|  ⇔  v + p/2 < alvo.
      if (value(e) + e.price / 2 >= goal - 1e-9) continue;
      const priority = ((goal - value(e)) / goal) * (1 + e.margin);
      if (priority > bestPriority) {
        best = e;
        bestPriority = priority;
      }
    }
    if (!best) break;
    best.bought++;
    remaining -= best.price;
  }

  for (const e of eligible) {
    if (e.bought > 0) continue;
    if (value(e) + e.price / 2 >= e.targetWeight * totalAfter - 1e-9) excluded.push({ ticker: e.ticker, reason: "já no peso-alvo" });
    else excluded.push({ ticker: e.ticker, reason: "caixa insuficiente para 1 ação" });
  }
  const lines: RebalanceLine[] = eligible
    .filter((e) => e.bought > 0)
    .map((e) => ({
      ticker: e.ticker,
      quantity: e.bought,
      price: e.price,
      amount: e.bought * e.price,
      targetWeight: e.targetWeight,
      weightBefore: totalBefore > 0 ? e.currentValue / totalBefore : 0,
      weightAfter: totalAfter > 0 ? value(e) / totalAfter : 0,
      margin: e.margin,
    }))
    .sort((a, b) => b.amount - a.amount);
  const invested = lines.reduce((a, l) => a + l.amount, 0);
  return { cash, invested, leftover: Math.max(0, cash) - invested, totalBefore, totalAfter, lines, excluded };
}
