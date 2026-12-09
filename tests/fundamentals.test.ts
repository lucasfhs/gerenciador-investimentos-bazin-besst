import { describe, expect, it } from "vitest";
import { cagr, dividendConsistency, marketCap, netDebtToEbitda, netDebtToEquity, payoutRatio, priceEarnings, priceToBook, returnOnEquity } from "@/domain/fundamentals";
import { adjustDividends } from "@/domain/dividends";
import { calDate } from "@/domain/dates";
import { computeScore, DEFAULT_WEIGHTS, parseWeights, payoutPoints } from "@/domain/score";

describe("valor de mercado e múltiplos", () => {
  it("soma as classes e aproxima classe sem cotação", () => {
    expect(marketCap({ shares: 100, price: 10 }, { shares: 50, price: 12 }).value).toBe(1600);
    const r = marketCap({ shares: 100, price: null }, { shares: 50, price: 12 });
    expect(r.value).toBe(1800);
    expect(r.approximated).toBe(true);
    expect(marketCap({ shares: 100, price: null }, { shares: 0, price: null }).value).toBeNull();
  });
  it("P/L, P/VP e ROE", () => {
    expect(priceEarnings(1000, 100)).toBe(10);
    expect(priceEarnings(1000, -100)).toBe(-10);
    expect(priceEarnings(1000, 0)).toBeNull();
    expect(priceToBook(1000, 500)).toBe(2);
    expect(priceToBook(1000, -5)).toBeNull();
    expect(returnOnEquity(100, 500)).toBeCloseTo(0.2);
    expect(returnOnEquity(100, null)).toBeNull();
  });
  it("payout e endividamento", () => {
    expect(payoutRatio(60, 100)).toBeCloseTo(0.6);
    expect(payoutRatio(60, -1)).toBeNull();
    expect(netDebtToEbitda(500, 100, 150, 50)).toBeCloseTo(2); // (500−100)/(150+50)
    expect(netDebtToEbitda(500, 100, -10, 5)).toBeNull();
    expect(netDebtToEquity(null, 100, 500)).toBeNull();
    expect(netDebtToEquity(300, 100, 400)).toBeCloseTo(0.5);
  });
  it("CAGR do lucro", () => {
    expect(cagr(100, 161.051, 5)).toBeCloseTo(0.1, 6);
    expect(cagr(-1, 100, 5)).toBeNull();
  });
});

describe("consistência de dividendos", () => {
  const ev = (y: number, m: number, v: number) => ({ type: "DIVIDENDO" as const, comDate: calDate(y, m, 15), value: v });
  it("conta anos pagos, detecta corte e regularidade", () => {
    const evs = adjustDividends(
      [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025].flatMap((y) =>
        [3, 6, 9, 12].map((m) => ev(y, m, y === 2024 ? 0.5 : 1)),
      ),
      [],
    );
    const c = dividendConsistency(evs, 2026, false);
    expect(c.yearsPaid10).toBe(10);
    expect(c.cutYear).toBe(2024);
    expect(c.regularity).toBe("TRIMESTRAL");
  });
  it("pagador anual e anos sem provento", () => {
    const evs = adjustDividends([2019, 2021, 2023, 2024, 2025].map((y) => ev(y, 5, 2)), []);
    const c = dividendConsistency(evs, 2026, false);
    expect(c.yearsPaid10).toBe(5);
    expect(c.regularity).toBe("ANUAL");
    expect(c.cutYear).toBe(2022); // 2021 pagou e 2022 não: ficar um ano sem pagar é corte
  });
});

describe("score", () => {
  const base = { dyAvg: 0.12, minYield: 0.06, yearsPaid10: 10, cutYear: null, payout: 0.6, roe: 0.2, leverage: 0, leverageKind: "EBITDA" as const, margin: 0.3 };
  it("ação perfeita vale 100", () => {
    expect(computeScore(base).score).toBeCloseTo(100, 6);
  });
  it("redistribui o peso de componentes sem dado e explica cada parte", () => {
    const r = computeScore({ ...base, leverage: null, roe: 0.1 });
    const roe = r.components.find((c) => c.key === "roe")!;
    expect(roe.points).toBeCloseTo(50);
    const total = DEFAULT_WEIGHTS.dy + DEFAULT_WEIGHTS.consistency + DEFAULT_WEIGHTS.payout + DEFAULT_WEIGHTS.roe + DEFAULT_WEIGHTS.margin;
    expect(roe.contribution).toBeCloseTo((50 * DEFAULT_WEIGHTS.roe) / total);
    expect(r.score).toBeCloseTo(100 - (50 * DEFAULT_WEIGHTS.roe) / total, 6);
    expect(r.components.find((c) => c.key === "debt")!.points).toBeNull();
  });
  it("sem dados suficientes não dá score", () => {
    expect(computeScore({ ...base, dyAvg: null, yearsPaid10: null, payout: null, roe: null }).score).toBeNull();
  });
  it("corte nos dividendos tira 20 pontos de consistência", () => {
    expect(computeScore({ ...base, cutYear: 2024 }).components.find((c) => c.key === "consistency")!.points).toBe(80);
  });
  it("regra do payout", () => {
    expect(payoutPoints(0)).toBe(50);
    expect(payoutPoints(0.5)).toBe(100);
    expect(payoutPoints(1.5)).toBe(0);
  });
  it("pesos configuráveis com valores inválidos voltando ao padrão", () => {
    expect(parseWeights('{"dy":50,"roe":-1}')).toEqual({ ...DEFAULT_WEIGHTS, dy: 50 });
    expect(parseWeights("lixo")).toEqual(DEFAULT_WEIGHTS);
  });
});
