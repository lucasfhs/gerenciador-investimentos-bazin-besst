/**
 * Score de dividendos (0–100), explicável.
 * Cada componente vira uma nota de 0 a 100 por uma regra linear simples; o score é a média
 * ponderada das notas DISPONÍVEIS (componente sem dado sai da conta e o peso é redistribuído).
 */

export type ScoreKey = "dy" | "consistency" | "payout" | "roe" | "debt" | "margin";

export type ScoreWeights = Record<ScoreKey, number>;

export const DEFAULT_WEIGHTS: ScoreWeights = { dy: 25, consistency: 25, payout: 15, roe: 15, debt: 10, margin: 10 };

export const SCORE_LABELS: Record<ScoreKey, string> = {
  dy: "DY médio",
  consistency: "Consistência",
  payout: "Payout sustentável",
  roe: "ROE",
  debt: "Endividamento",
  margin: "Margem até o teto",
};

export interface ScoreInput {
  dyAvg: number | null;
  minYield: number;
  yearsPaid10: number | null;
  cutYear: number | null;
  payout: number | null;
  roe: number | null;
  /** Dívida líquida/EBITDA (empresas) ou dívida líquida/PL (bancos e seguradoras). */
  leverage: number | null;
  leverageKind: "EBITDA" | "PL";
  margin: number | null;
}

export interface ScoreComponent {
  key: ScoreKey;
  label: string;
  /** Valor bruto usado (para exibir). */
  value: number | null;
  /** Nota 0–100 ou null se indisponível. */
  points: number | null;
  weight: number;
  /** Pontos efetivos no score final (nota × peso ÷ soma dos pesos disponíveis). */
  contribution: number;
  rule: string;
}

export interface ScoreResult {
  score: number | null;
  components: ScoreComponent[];
}

const clamp = (x: number) => Math.max(0, Math.min(100, x));
/** Interpolação linear: `a` vale 0 pontos, `b` vale 100 (a pode ser maior que b para escalas invertidas). */
const lerp = (x: number, a: number, b: number) => clamp(((x - a) / (b - a)) * 100);

export function payoutPoints(p: number): number {
  if (p < 0) return 0;
  if (p < 0.3) return 50 + (p / 0.3) * 50; // paga pouco: até 100 em 30%
  if (p <= 0.8) return 100; // faixa saudável
  return lerp(p, 1.5, 0.8); // acima de 80% cai até 0 em 150%
}

export function computeScore(input: ScoreInput, weights: ScoreWeights = DEFAULT_WEIGHTS): ScoreResult {
  const lev = input.leverageKind;
  const raw: Omit<ScoreComponent, "contribution">[] = [
    {
      key: "dy",
      label: SCORE_LABELS.dy,
      value: input.dyAvg,
      points: input.dyAvg === null ? null : lerp(input.dyAvg, 0, 2 * input.minYield),
      weight: weights.dy,
      rule: `0 pontos com DY 0%, 100 com DY ≥ ${((2 * input.minYield) * 100).toFixed(0)}% (2× o yield mínimo)`,
    },
    {
      key: "consistency",
      label: SCORE_LABELS.consistency,
      value: input.yearsPaid10,
      points: input.yearsPaid10 === null ? null : clamp(input.yearsPaid10 * 10 - (input.cutYear !== null ? 20 : 0)),
      weight: weights.consistency,
      rule: "10 pontos por ano com proventos nos últimos 10; −20 se houve corte > 25% nos últimos 5 anos",
    },
    {
      key: "payout",
      label: SCORE_LABELS.payout,
      value: input.payout,
      points: input.payout === null ? null : payoutPoints(input.payout),
      weight: weights.payout,
      rule: "100 entre 30% e 80%; de 50 a 100 abaixo de 30%; cai até 0 em 150%",
    },
    {
      key: "roe",
      label: SCORE_LABELS.roe,
      value: input.roe,
      points: input.roe === null ? null : lerp(input.roe, 0, 0.2),
      weight: weights.roe,
      rule: "0 pontos com ROE ≤ 0%, 100 com ROE ≥ 20%",
    },
    {
      key: "debt",
      label: SCORE_LABELS.debt,
      value: input.leverage,
      points: input.leverage === null ? null : lev === "EBITDA" ? lerp(input.leverage, 3.5, 0) : lerp(input.leverage, 2, 0),
      weight: weights.debt,
      rule: lev === "EBITDA" ? "100 com dívida líquida/EBITDA ≤ 0, 0 com ≥ 3,5" : "100 com dívida líquida/PL ≤ 0, 0 com ≥ 2",
    },
    {
      key: "margin",
      label: SCORE_LABELS.margin,
      value: input.margin,
      points: input.margin === null ? null : lerp(input.margin, -0.5, 0.3),
      weight: weights.margin,
      rule: "0 pontos com cotação 50% acima do teto (margem −50%), 100 com margem ≥ +30%",
    },
  ];
  const available = raw.filter((c) => c.points !== null && c.weight > 0);
  const totalWeight = available.reduce((a, c) => a + c.weight, 0);
  const components = raw.map((c) => ({
    ...c,
    contribution: c.points !== null && totalWeight > 0 && c.weight > 0 ? (c.points * c.weight) / totalWeight : 0,
  }));
  // Com menos da metade do peso disponível o score não é confiável.
  const allWeight = raw.reduce((a, c) => a + Math.max(0, c.weight), 0);
  const score = totalWeight > 0 && totalWeight >= allWeight / 2 ? components.reduce((a, c) => a + c.contribution, 0) : null;
  return { score, components };
}

export function parseWeights(json: string | null | undefined): ScoreWeights {
  try {
    const w = JSON.parse(json ?? "{}") as Partial<ScoreWeights>;
    const out = { ...DEFAULT_WEIGHTS };
    for (const k of Object.keys(DEFAULT_WEIGHTS) as ScoreKey[]) {
      const v = w[k];
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) out[k] = v;
    }
    return out;
  } catch {
    return { ...DEFAULT_WEIGHTS };
  }
}
