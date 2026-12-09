/**
 * Números reais da DFP 2025 (CVM), conferidos à mão nos CSVs (valores em R$ mil × 1000):
 * Taesa (CVM 20257): lucro 1.579.863; EBIT 2.736.283; D&A 63.258; PL 7.608.982;
 *   empréstimos e financiamentos (circ. 1.340.773 + não circ. 9.633.669) = 10.974.442; caixa 741.596.
 * Banco do Brasil (CVM 1023): lucro atribuído aos controladores 13.698.124; PL do controlador 189.207.675;
 *   sem linha de empréstimos e financiamentos (formato de instituição financeira).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { extractPeriod, latestPeriodEnd, parseCvmCsv, ttm } from "@/ingest/sources/cvmParse";

const load = (name: string) => parseCvmCsv(readFileSync(path.join(__dirname, `fixtures/cvm-${name}-2025.csv`), "utf8"), new Set([20257, 1023]));
const set = { dre: load("DRE"), bpa: load("BPA"), bpp: load("BPP"), dfc: load("DFC") };
const only = (cd: number) => ({
  dre: set.dre.filter((r) => r.cdCvm === cd),
  bpa: set.bpa.filter((r) => r.cdCvm === cd),
  bpp: set.bpp.filter((r) => r.cdCvm === cd),
  dfc: set.dfc.filter((r) => r.cdCvm === cd),
});

describe("CVM DFP", () => {
  it("aplica a escala (MIL) e lê o período mais recente", () => {
    expect(latestPeriodEnd(set.dre)).toBe("2025-12-31");
  });

  it("Taesa: lucro, EBIT, D&A, PL, dívida e caixa", () => {
    const p = extractPeriod(only(20257), "ÚLTIMO", "2025-12-31");
    expect(p.netIncome).toBe(1_579_863_000);
    expect(p.ebit).toBe(2_736_283_000);
    expect(p.da).toBe(63_258_000);
    expect(p.equity).toBe(7_608_982_000);
    expect(p.grossDebt).toBe(10_974_442_000);
    expect(p.cash).toBe(741_596_000);
    expect(p.financialFormat).toBe(false);
  });

  it("Banco do Brasil: lucro e PL do controlador; dívida não se aplica", () => {
    const p = extractPeriod(only(1023), "ÚLTIMO", "2025-12-31");
    expect(p.netIncome).toBe(13_698_124_000);
    expect(p.equity).toBe(189_207_675_000);
    expect(p.grossDebt).toBeNull();
    expect(p.financialFormat).toBe(true);
  });

  it("período anterior (PENÚLTIMO) também é lido", () => {
    const p = extractPeriod(only(20257), "PENÚLTIMO", "2024-12-31");
    expect(p.netIncome).not.toBeNull();
  });

  it("TTM = anual anterior + acumulado do ano − acumulado do ano anterior", () => {
    expect(ttm(100, 80, 70)).toBe(110);
    expect(ttm(null, 80, 70)).toBeNull();
  });
});

import { extractNetIncome, type CvmRow } from "@/ingest/sources/cvmParse";
describe("linha do controlador zerada", () => {
  const row = (conta: string, ds: string, value: number): CvmRow => ({ cdCvm: 1, statement: "consolidado", ordem: "ÚLTIMO", dtIni: "2026-01-01", dtFim: "2026-09-30", conta, ds, value });
  it("usa o total quando a linha do controlador vem zerada", () => {
    expect(extractNetIncome([row("3.11", "Lucro/Prejuízo Consolidado do Período", 1281517), row("3.11.01", "Atribuído a Sócios da Empresa Controladora", 0)])).toBe(1281517);
  });
  it("usa a linha do controlador quando preenchida", () => {
    expect(extractNetIncome([row("3.11", "Lucro/Prejuízo Consolidado do Período", 100), row("3.11.01", "Atribuído a Sócios da Empresa Controladora", 80)])).toBe(80);
  });
});
