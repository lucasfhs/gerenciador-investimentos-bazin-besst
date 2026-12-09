import { describe, expect, it } from "vitest";
import { ceilingPrice, dividendYield, marginToCeiling, resolveMinYield, signalFor } from "@/domain/bazin";

describe("preço-teto (Bazin)", () => {
  it("divide o provento médio pelo yield mínimo", () => {
    expect(ceilingPrice(1.2, 0.06)).toBeCloseTo(20, 10);
    expect(ceilingPrice(1.2, 0.08)).toBeCloseTo(15, 10);
  });
  it("provento zero (com histórico) dá teto zero, não nulo", () => {
    expect(ceilingPrice(0, 0.06)).toBe(0);
  });
  it("dado faltante ou yield inválido dá null", () => {
    expect(ceilingPrice(null, 0.06)).toBeNull();
    expect(ceilingPrice(1, 0)).toBeNull();
    expect(ceilingPrice(-1, 0.06)).toBeNull();
  });
});

describe("margem até o teto", () => {
  it("teto ÷ cotação − 1", () => {
    expect(marginToCeiling(20, 16)).toBeCloseTo(0.25, 10);
    expect(marginToCeiling(20, 25)).toBeCloseTo(-0.2, 10);
  });
  it("null quando falta dado ou cotação não positiva", () => {
    expect(marginToCeiling(null, 10)).toBeNull();
    expect(marginToCeiling(10, null)).toBeNull();
    expect(marginToCeiling(10, 0)).toBeNull();
  });
});

describe("sinal", () => {
  it("abaixo, perto (até 5% acima) e acima do teto", () => {
    expect(signalFor(20, 20)).toBe("ABAIXO");
    expect(signalFor(19, 20)).toBe("ABAIXO");
    expect(signalFor(21, 20)).toBe("PERTO");
    expect(signalFor(21, 20, 0.05)).toBe("PERTO");
    expect(signalFor(21.01, 20, 0.05)).toBe("ACIMA");
  });
  it("limiar configurável", () => {
    expect(signalFor(21.5, 20, 0.1)).toBe("PERTO");
    expect(signalFor(20.5, 20, 0)).toBe("ACIMA");
  });
  it("null sem dados", () => {
    expect(signalFor(null, 20)).toBeNull();
    expect(signalFor(10, null)).toBeNull();
  });
});

describe("DY e yield mínimo por setor", () => {
  it("dividend yield", () => {
    expect(dividendYield(2, 40)).toBeCloseTo(0.05, 10);
    expect(dividendYield(null, 40)).toBeNull();
    expect(dividendYield(2, 0)).toBeNull();
  });
  it("usa o yield do setor quando configurado", () => {
    expect(resolveMinYield(0.06, { Bancos: 0.08 }, "Bancos")).toBe(0.08);
    expect(resolveMinYield(0.06, { Bancos: 0.08 }, "Energia")).toBe(0.06);
    expect(resolveMinYield(0.06, {}, null)).toBe(0.06);
  });
});
