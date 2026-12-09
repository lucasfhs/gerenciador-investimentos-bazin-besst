import { describe, expect, it } from "vitest";
import { calDate, parseBrDate, addYears, todaySP } from "@/domain/dates";
import { adjustDividends, averageAnnualDividend, averageDividendYield, dividends12m, median } from "@/domain/dividends";
import { adjustPerShare, cumulativeMultiplier, multiplierFromB3 } from "@/domain/splits";
import type { DividendEvent } from "@/domain/types";

const d = (s: string) => parseBrDate(s)!;
const div = (date: string, value: number, type: DividendEvent["type"] = "DIVIDENDO"): DividendEvent => ({
  type,
  comDate: d(date),
  value,
});

describe("datas", () => {
  it("lê dd/mm/aaaa e rejeita a data-sentinela da B3", () => {
    expect(parseBrDate("16/11/2026")!.toISOString()).toBe("2026-11-16T00:00:00.000Z");
    expect(parseBrDate("31/12/9999")).toBeNull();
    expect(parseBrDate("")).toBeNull();
  });
  it("soma anos tratando 29/02", () => {
    expect(addYears(calDate(2024, 2, 29), -1).toISOString()).toBe("2023-02-28T00:00:00.000Z");
  });
  it("hoje em São Paulo vira o dia certo mesmo após 21h", () => {
    // 01:30 UTC de 09/12 ainda é 08/12 em São Paulo (UTC−3)
    expect(todaySP(new Date("2026-12-09T01:30:00Z")).toISOString()).toBe("2026-12-08T00:00:00.000Z");
  });
});

describe("desdobramentos e grupamentos", () => {
  it("converte o fator da B3", () => {
    expect(multiplierFromB3("DESDOBRAMENTO", 300)).toBe(4);
    expect(multiplierFromB3("BONIFICACAO", 5)).toBeCloseTo(1.05, 10);
    expect(multiplierFromB3("GRUPAMENTO", 0.1)).toBe(0.1);
    expect(multiplierFromB3("OUTRO", 2)).toBeNull();
  });
  it("ajusta valores anteriores (inclusive na data-com) e não os posteriores", () => {
    const splits = [{ comDate: d("10/06/2024"), multiplier: 2 }];
    expect(adjustPerShare(1, d("10/06/2024"), splits)).toBe(0.5);
    expect(adjustPerShare(1, d("11/06/2024"), splits)).toBe(1);
    expect(cumulativeMultiplier(d("01/01/2020"), [...splits, { comDate: d("01/01/2022"), multiplier: 0.1 }])).toBeCloseTo(0.2);
  });
});

describe("proventos", () => {
  it("mediana", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it("ajusta por desdobramento antes de somar", () => {
    const evs = adjustDividends([div("01/03/2024", 2), div("01/09/2024", 1)], [{ comDate: d("01/06/2024"), multiplier: 2 }]);
    expect(evs.map((e) => e.adjustedValue)).toEqual([1, 1]);
  });

  it("diferencia dividendo de JCP mas soma os dois", () => {
    const evs = adjustDividends([div("01/03/2026", 1, "DIVIDENDO"), div("01/03/2026", 0.5, "JCP")], []);
    expect(evs.map((e) => e.type).sort()).toEqual(["DIVIDENDO", "JCP"]);
    expect(dividends12m(evs, d("30/11/2026"))).toBeCloseTo(1.5, 10);
  });

  it("janela de 12 meses é (ref − 1 ano, ref]", () => {
    const evs = adjustDividends([div("30/11/2025", 1), div("01/12/2025", 2), div("30/11/2026", 3)], []);
    expect(dividends12m(evs, d("30/11/2026"))).toBe(5);
  });

  it("marca proventos extraordinários e respeita decisão manual", () => {
    const base = ["15/03", "15/06", "15/09", "15/12"].flatMap((dm) =>
      [2022, 2023, 2024].map((y) => div(`${dm}/${y}`, 1)),
    );
    // total anual típico = 4; um pagamento único de 7 supera 1,5 × 4 = 6
    const extra = div("20/10/2023", 7);
    const evs = adjustDividends([...base, extra], [], { factor: 1.5 });
    expect(evs.filter((e) => e.extraordinary).map((e) => e.value)).toEqual([7]);
    // um pagamento de 5 não chega lá
    expect(adjustDividends([...base, div("20/10/2023", 5)], []).some((e) => e.extraordinary)).toBe(false);

    const manual = adjustDividends([...base, { ...extra, extraordinaryManual: false }], [], { factor: 1.5 });
    expect(manual.some((e) => e.extraordinary)).toBe(false);
  });

  it("pagador anual concentrado não é marcado", () => {
    const evs = adjustDividends([2021, 2022, 2023, 2024].map((y) => div(`10/05/${y}`, 3)), []);
    expect(evs.some((e) => e.extraordinary)).toBe(false);
  });

  it("não marca nada automaticamente com poucos anos vizinhos", () => {
    const evs = adjustDividends([div("01/01/2024", 1), div("01/02/2024", 10)], []);
    expect(evs.some((e) => e.extraordinary)).toBe(false);
  });

  it("média anual de N anos divide por N e conta anos com pagamento", () => {
    const evs = adjustDividends([div("10/05/2024", 2), div("10/05/2025", 4), div("10/05/2026", 6)], []);
    const r = averageAnnualDividend(evs, d("30/11/2026"), 3, false, d("01/01/2010"));
    expect(r.value).toBeCloseTo(4, 10);
    expect(r.yearsWithPayment).toBe(3);
    expect(r.shortHistory).toBe(false);

    const r5 = averageAnnualDividend(evs, d("30/11/2026"), 5, false, d("01/01/2010"));
    expect(r5.value).toBeCloseTo(12 / 5, 10);
    expect(r5.yearsWithPayment).toBe(3); // anos sem provento contam como zero
  });

  it("exclui extraordinários da média quando pedido", () => {
    // 2023 a 2025: R$ 1 por mês (12/ano); em 2026 um pagamento único de 20 (> 1,5 × 12)
    const base = [2023, 2024, 2025].flatMap((y) =>
      Array.from({ length: 12 }, (_, i) => div(`15/${String(i + 1).padStart(2, "0")}/${y}`, 1)),
    );
    const evs = adjustDividends([...base, div("20/06/2026", 20)], []);
    const com = averageAnnualDividend(evs, d("30/11/2026"), 1, false, d("01/01/2010"));
    const sem = averageAnnualDividend(evs, d("30/11/2026"), 1, true, d("01/01/2010"));
    expect(com.value! - sem.value!).toBeCloseTo(20, 10);
    expect(sem.excludedExtraordinary).toBe(1);
  });

  it("histórico desconhecido dá null (nunca zero) e histórico curto é sinalizado", () => {
    expect(averageAnnualDividend([], d("30/11/2026"), 5, false, null).value).toBeNull();
    const evs = adjustDividends([div("10/05/2025", 1)], []);
    expect(averageAnnualDividend(evs, d("30/11/2026"), 5, false, d("01/01/2024")).shortHistory).toBe(true);
  });

  it("DY médio de N anos-calendário usa o fechamento de cada ano", () => {
    const evs = adjustDividends([div("10/05/2024", 2), div("10/05/2025", 3)], []);
    const prices = new Map([[2024, 40], [2025, 30]]);
    const r = averageDividendYield(evs, prices, 2026, 2, false);
    expect(r.value).toBeCloseTo((0.05 + 0.1) / 2, 10);
    expect(r.yearsUsed).toBe(2);
    expect(averageDividendYield(evs, new Map(), 2026, 2, false).value).toBeNull();
  });
});
