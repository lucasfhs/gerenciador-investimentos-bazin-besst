import { describe, expect, it } from "vitest";
import { targetWeights } from "@/domain/portfolio";

const item = (ticker: string, sector: string, manualWeight: number | null = null) => ({ ticker, sector, manualWeight });

describe("pesos-alvo", () => {
  it("divide igualmente dentro do setor", () => {
    const r = targetWeights(
      [{ sector: "Seguros", weight: 0.25, splitMode: "EQUAL" }, { sector: "Saneamento", weight: 0.75, splitMode: "EQUAL" }],
      [item("BBSE3", "Seguros"), item("CXSE3", "Seguros"), item("PSSA3", "Seguros"), item("SAPR4", "Saneamento")],
    );
    expect(r.byTicker.get("BBSE3")).toBeCloseTo(0.25 / 3, 10);
    expect(r.byTicker.get("SAPR4")).toBeCloseTo(0.75, 10);
    expect(r.warnings).toEqual([]);
  });

  it("modo manual: pesos informados e o resto dividido entre os demais", () => {
    const r = targetWeights(
      [{ sector: "Bancos", weight: 1, splitMode: "MANUAL" }],
      [item("ITSA4", "Bancos", 0.5), item("BBAS3", "Bancos"), item("BBDC4", "Bancos")],
    );
    expect(r.byTicker.get("ITSA4")).toBeCloseTo(0.5, 10);
    expect(r.byTicker.get("BBAS3")).toBeCloseTo(0.25, 10);
  });

  it("normaliza pesos manuais acima de 100% e avisa", () => {
    const r = targetWeights([{ sector: "X", weight: 0.4, splitMode: "MANUAL" }], [item("A", "X", 0.8), item("B", "X", 0.8)]);
    expect(r.byTicker.get("A")).toBeCloseTo(0.2, 10);
    expect(r.warnings.join()).toMatch(/normalizados/);
  });

  it("avisa quando setores não somam 100% ou faltam no alvo", () => {
    const r = targetWeights([{ sector: "Energia", weight: 0.35, splitMode: "EQUAL" }], [item("TAEE11", "Energia"), item("X", "Outro")]);
    expect(r.byTicker.get("X")).toBeNull();
    expect(r.warnings.join(" ")).toMatch(/somam 35,0%/);
    expect(r.warnings.join(" ")).toMatch(/"Outro" não tem peso-alvo/);
  });
});
