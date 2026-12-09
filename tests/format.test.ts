import { describe, expect, it } from "vitest";
import { fmtBRL, fmtDate, fmtDateTime, fmtPct, fmtVolume } from "@/lib/format";

const nbsp = (s: string) => s.replace(/ /g, " ");

describe("formatação pt-BR", () => {
  it("moeda com vírgula decimal e traço para faltante (nunca zero)", () => {
    expect(nbsp(fmtBRL(1234.5))).toBe("R$ 1.234,50");
    expect(fmtBRL(null)).toBe("—");
    expect(fmtBRL(Number.NaN)).toBe("—");
  });
  it("percentual", () => {
    expect(nbsp(fmtPct(0.0798))).toBe("8,0%");
    expect(nbsp(fmtPct(0.6325, true))).toBe("+63,3%");
    expect(fmtPct(undefined)).toBe("—");
  });
  it("volume compacto", () => {
    expect(fmtVolume(98_309_544)).toBe("R$ 98,3 mi");
  });
  it("data de calendário não volta um dia por causa do fuso", () => {
    expect(fmtDate(new Date("2026-12-04T00:00:00Z"))).toBe("04/12/2026");
  });
  it("instantes em horário de São Paulo", () => {
    expect(fmtDateTime(new Date("2026-12-09T01:30:00Z"))).toBe("08/12/2026 22:30");
  });
});
