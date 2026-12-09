import { describe, expect, it } from "vitest";
import { suggestAporte, type RebalanceCandidate } from "@/domain/rebalance";

const c = (ticker: string, price: number, targetWeight: number, currentValue: number, margin = 0.1, signal: RebalanceCandidate["signal"] = "ABAIXO"): RebalanceCandidate => ({
  ticker,
  price,
  ceiling: price * (1 + margin),
  margin,
  signal,
  targetWeight,
  currentValue,
});

describe("sugestão de aporte", () => {
  it("só compra abaixo do teto e com peso-alvo; explica exclusões", () => {
    const r = suggestAporte(1000, [c("AAAA3", 10, 0.5, 0), c("BBBB3", 10, 0.5, 0, -0.1, "ACIMA"), { ...c("CCCC3", 10, 0.5, 0), targetWeight: null }]);
    expect(r.lines.map((l) => l.ticker)).toEqual(["AAAA3"]);
    expect(r.excluded.map((e) => e.reason)).toEqual(["acima do teto", "sem peso-alvo"]);
  });
  it("prioriza o maior déficit e não passa do alvo", () => {
    // Total depois = 1000 + 1000 = 2000. A: alvo 50% (1000), tem 800 → déficit 200. B: alvo 50%, tem 200 → déficit 800.
    const r = suggestAporte(1000, [c("AAAA3", 10, 0.5, 800), c("BBBB3", 10, 0.5, 200)]);
    const a = r.lines.find((l) => l.ticker === "AAAA3")!;
    const b = r.lines.find((l) => l.ticker === "BBBB3")!;
    expect(b.quantity).toBe(80);
    expect(a.quantity).toBe(20);
    expect(r.leftover).toBeCloseTo(0);
    expect(b.weightAfter).toBeCloseTo(0.5);
  });
  it("lote fracionário: compra unidade a unidade e devolve a sobra", () => {
    const r = suggestAporte(105, [c("AAAA3", 30, 1, 0)]);
    expect(r.lines[0].quantity).toBe(3);
    expect(r.leftover).toBeCloseTo(15);
  });
  it("com déficits iguais, margem maior tem prioridade", () => {
    // Alvo de cada uma = 6; só cabe 1 ação de 10: vai para a de margem maior.
    const r = suggestAporte(12, [c("AAAA3", 10, 0.5, 0, 0.05), c("BBBB3", 10, 0.5, 0, 0.3)]);
    expect(r.lines.map((l) => l.ticker)).toEqual(["BBBB3"]);
    expect(r.excluded).toEqual([{ ticker: "AAAA3", reason: "caixa insuficiente para 1 ação" }]);
  });
  it("passa do alvo no máximo por meia ação", () => {
    // alvo = 100% de 25 = 25; ações de 10: compra 2 (20) e a 3ª (30) ficaria 5 acima, mais perto que 5 abaixo? empate não compra
    const r = suggestAporte(25, [c("AAAA3", 10, 1, 0)]);
    expect(r.lines[0].quantity).toBe(2);
  });
});
