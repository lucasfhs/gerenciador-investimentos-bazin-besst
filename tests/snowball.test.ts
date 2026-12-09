import { describe, expect, it } from "vitest";
import { simulateSnowball } from "@/domain/snowball";

describe("simulador bola de neve", () => {
  it("sem crescimento nem renda, patrimônio = aportes", () => {
    const r = simulateSnowball({ initial: 1000, monthly: 100, years: 2, dy: 0, dividendGrowth: 0, reinvest: true });
    expect(r.years).toHaveLength(2);
    expect(r.years[1].wealth).toBeCloseTo(1000 + 2400);
    expect(r.years[1].contributed).toBeCloseTo(3400);
  });
  it("reinvestir 12% a.a. sem aporte compõe mensalmente (1%/mês)", () => {
    const r = simulateSnowball({ initial: 1000, monthly: 0, years: 1, dy: 0.12, dividendGrowth: 0, reinvest: true });
    expect(r.years[0].wealth).toBeCloseTo(1000 * 1.01 ** 12, 6);
  });
  it("sem reinvestir a renda fica de fora e o patrimônio não cresce", () => {
    const r = simulateSnowball({ initial: 1000, monthly: 0, years: 1, dy: 0.12, dividendGrowth: 0, reinvest: false });
    expect(r.years[0].wealth).toBeCloseTo(1000);
    expect(r.years[0].incomeWithdrawn).toBeCloseTo(120);
  });
  it("crescimento dos dividendos valoriza o patrimônio na mesma taxa", () => {
    const r = simulateSnowball({ initial: 1000, monthly: 0, years: 1, dy: 0, dividendGrowth: 0.05, reinvest: true });
    expect(r.years[0].wealth).toBeCloseTo(1050, 6);
  });
  it("aplica IR e encontra o mês da meta", () => {
    const r = simulateSnowball({ initial: 120_000, monthly: 0, years: 1, dy: 0.1, dividendGrowth: 0, reinvest: false, taxRate: 0.15, goalMonthlyIncome: 850 });
    expect(r.years[0].monthlyIncome).toBeCloseTo(850);
    expect(r.goalMonth).toBe(1);
    expect(simulateSnowball({ initial: 1000, monthly: 0, years: 1, dy: 0.1, dividendGrowth: 0, reinvest: false, goalMonthlyIncome: 1e6 }).goalMonth).toBeNull();
  });
  it("corrige o aporte anualmente quando pedido", () => {
    const r = simulateSnowball({ initial: 0, monthly: 100, years: 2, dy: 0, dividendGrowth: 0.1, reinvest: true, growContribution: true });
    expect(r.years[1].contributed).toBeCloseTo(1200 + 1320);
  });
});
