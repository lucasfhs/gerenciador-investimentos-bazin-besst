/**
 * Caso real conferido à mão: TAEE11 (unit da Taesa), referência 04/12/2026.
 *
 * Fonte: B3, GetListedCashDividends, proventos da unit (typeStock UNT), baixados em 08/12/2026
 * (tests/fixtures/taee11-proventos.json). Fechamento de 04/12/2026 no COTAHIST da B3: R$ 39,15.
 *
 * Conta feita à mão (planilha/Python), fora do código do app:
 *   35 proventos com data-com em (04/12/2021, 04/12/2026], dividendos + JCP brutos
 *   soma = R$ 19,17317301277  →  média anual (÷ 5) = R$ 3,834634602554
 *   preço-teto a 6% = 3,834634602554 ÷ 0,06 = R$ 63,9106
 *   margem = 63,9106 ÷ 39,15 − 1 = +63,25%
 *   proventos 12m (data-com em (04/12/2025, 04/12/2026]) = R$ 3,12420492009 → DY 12m = 7,98%
 * Sem desdobramentos desde 2012.
 */
import { describe, expect, it } from "vitest";
import fixture from "./fixtures/taee11-proventos.json";
import { ceilingPrice, dividendYield, marginToCeiling, signalFor } from "@/domain/bazin";
import { parseBrDate } from "@/domain/dates";
import { adjustDividends, averageAnnualDividend, dividends12m } from "@/domain/dividends";
import { parseBrNumber, mapB3DividendLabel } from "@/ingest/sources/b3Parse";

describe("TAEE11 conferido à mão", () => {
  const events = adjustDividends(
    fixture.events.map((e) => ({
      type: mapB3DividendLabel(e.type),
      comDate: parseBrDate(e.comDate)!,
      value: parseBrNumber(e.value)!,
    })),
    [],
  );
  const ref = parseBrDate("04/12/2026")!;
  const price = 39.15;

  it("nenhum provento do período é extraordinário (fator padrão 1,5)", () => {
    expect(events.filter((e) => e.comDate > parseBrDate("04/12/2021")! && e.extraordinary)).toHaveLength(0);
  });

  it("bate a média, o teto, a margem e o DY 12m", () => {
    const avg = averageAnnualDividend(events, ref, 5, true, parseBrDate("01/01/2019"));
    expect(avg.value).toBeCloseTo(3.834634602554, 9);
    expect(avg.yearsWithPayment).toBe(5);
    const teto = ceilingPrice(avg.value, 0.06)!;
    expect(teto).toBeCloseTo(63.9106, 4);
    expect(marginToCeiling(teto, price)).toBeCloseTo(0.6325, 4);
    expect(signalFor(price, teto)).toBe("ABAIXO");
    expect(dividends12m(events, ref)).toBeCloseTo(3.12420492009, 9);
    expect(dividendYield(dividends12m(events, ref), price)).toBeCloseTo(0.0798, 4);
  });
});
