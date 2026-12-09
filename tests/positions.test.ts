import { describe, expect, it } from "vitest";
import { calDate } from "@/domain/dates";
import { adjustDividends } from "@/domain/dividends";
import { addMonths, computePosition, monthlyIncome, quantityAt, receivedDividends, yieldOnCost, type Trade } from "@/domain/positions";

const buy = (y: number, m: number, d: number, quantity: number, price: number, fees = 0): Trade => ({ date: calDate(y, m, d), ticker: "XPTO3", side: "COMPRA", quantity, price, fees });
const sell = (y: number, m: number, d: number, quantity: number, price: number, fees = 0): Trade => ({ ...buy(y, m, d, quantity, price, fees), side: "VENDA" });

describe("preço médio e posição", () => {
  it("compras somam custo com taxas; venda baixa pelo médio e realiza lucro", () => {
    const p = computePosition("XPTO3", [buy(2024, 1, 10, 100, 10, 5), buy(2024, 2, 10, 100, 12, 5), sell(2024, 3, 10, 50, 15, 2)], []);
    // custo 1000+5+1200+5 = 2210 por 200 ações → médio 11,05
    expect(p.avgPrice).toBeCloseTo(11.05);
    expect(p.quantity).toBe(150);
    expect(p.cost).toBeCloseTo(1657.5);
    // 50 × 15 − 2 − 50 × 11,05 = 195,5
    expect(p.realized).toBeCloseTo(195.5);
  });
  it("converte para a base atual após desdobramento", () => {
    // desdobramento 1:2 com data-com 01/06/2024: compra anterior dobra de quantidade e o médio cai pela metade
    const p = computePosition("XPTO3", [buy(2024, 1, 10, 100, 20)], [{ comDate: calDate(2024, 6, 1), multiplier: 2 }]);
    expect(p.quantity).toBe(200);
    expect(p.avgPrice).toBeCloseTo(10);
  });
  it("venda maior que a posição é erro", () => {
    expect(() => computePosition("XPTO3", [buy(2024, 1, 10, 10, 10), sell(2024, 1, 11, 20, 10)], [])).toThrow(/maior que a posição/);
  });
  it("zerar a posição zera o custo", () => {
    const p = computePosition("XPTO3", [buy(2024, 1, 10, 10, 10), sell(2024, 1, 11, 10, 11)], []);
    expect(p.quantity).toBe(0);
    expect(p.avgPrice).toBe(0);
    expect(p.realized).toBeCloseTo(10);
  });
});

describe("proventos recebidos", () => {
  const trades = [buy(2024, 1, 10, 100, 10)];
  const events = adjustDividends(
    [
      { type: "DIVIDENDO" as const, comDate: calDate(2024, 1, 9), value: 1, paymentDate: calDate(2024, 2, 1) }, // antes da compra: não recebe
      { type: "JCP" as const, comDate: calDate(2024, 1, 10), value: 0.5, paymentDate: calDate(2024, 2, 1) }, // compra na data-com: recebe
      { type: "DIVIDENDO" as const, comDate: calDate(2024, 6, 10), value: 0.3, paymentDate: null },
    ],
    [],
  );
  it("cruza data-com com a posição e aplica a alíquota configurada", () => {
    const r = receivedDividends("XPTO3", trades, [], events, { JCP: 0.15 });
    expect(r).toHaveLength(2);
    const jcp = r.find((x) => x.type === "JCP")!;
    expect(jcp.gross).toBeCloseTo(50);
    expect(jcp.net).toBeCloseTo(42.5);
    const div = r.find((x) => x.type === "DIVIDENDO")!;
    expect(div.net).toBeCloseTo(30);
    expect(div.estimatedPayment).toBe(true);
  });
  it("quantidade na data-com respeita compras posteriores", () => {
    expect(quantityAt("XPTO3", trades, [], calDate(2024, 1, 9))).toBe(0);
    expect(quantityAt("XPTO3", trades, [], calDate(2024, 1, 10))).toBe(100);
  });
});

describe("renda mensal", () => {
  it("histórico, declarado e estimado sem contar duas vezes", () => {
    const trades = [buy(2025, 1, 2, 100, 10)];
    const events = adjustDividends(
      [
        { type: "DIVIDENDO" as const, comDate: calDate(2025, 3, 1), value: 1, paymentDate: calDate(2025, 3, 20) }, // pago
        { type: "DIVIDENDO" as const, comDate: calDate(2025, 9, 1), value: 1, paymentDate: calDate(2025, 9, 20) }, // pago
        { type: "DIVIDENDO" as const, comDate: calDate(2026, 2, 20), value: 2, paymentDate: calDate(2026, 3, 20) }, // declarado, data-com futura
      ],
      [],
    );
    const today = calDate(2026, 1, 15);
    const received = receivedDividends("XPTO3", trades, [], events, {});
    const months = monthlyIncome(received, new Map([["XPTO3", 100]]), new Map([["XPTO3", events]]), {}, today);
    const by = new Map(months.map((m) => [m.month, m]));
    expect(by.get("2025-03")!.received).toBe(100);
    expect(by.get("2025-09")!.received).toBe(100);
    expect(by.get("2026-03")!.declared).toBe(200);
    expect(by.get("2026-03")!.estimated).toBe(0); // já declarado no mês: sem estimativa
    expect(by.get("2026-09")!.estimated).toBe(100); // repete setembro do ano anterior
    expect(months).toHaveLength(25);
  });
  it("aritmética de meses", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
  });
  it("yield on cost", () => {
    expect(yieldOnCost(1.2, 10)).toBeCloseTo(0.12);
    expect(yieldOnCost(null, 10)).toBeNull();
    expect(yieldOnCost(1, 0)).toBeNull();
  });
});
