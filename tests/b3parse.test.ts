import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { mapB3DividendLabel, mapB3Sector, matchTypeStock, parseBrNumber, parseCotahist } from "@/ingest/sources/b3Parse";

describe("parsers B3", () => {
  it("números no formato brasileiro", () => {
    expect(parseBrNumber("1.033.496.721")).toBe(1033496721);
    expect(parseBrNumber("0,35203605232")).toBeCloseTo(0.35203605232, 12);
    expect(parseBrNumber("")).toBeNull();
    expect(parseBrNumber(null)).toBeNull();
  });

  it("tipo de provento", () => {
    expect(mapB3DividendLabel("DIVIDENDO")).toBe("DIVIDENDO");
    expect(mapB3DividendLabel("JRS CAP PROPRIO")).toBe("JCP");
    expect(mapB3DividendLabel("RENDIMENTO")).toBe("RENDIMENTO");
    expect(mapB3DividendLabel("REST CAP DIN")).toBe("RESTITUICAO");
  });

  it("COTAHIST: só ações do lote padrão, com preços e volume corretos", () => {
    const text = readFileSync(path.join(__dirname, "fixtures/cotahist-sample.txt"), "latin1");
    const rows = parseCotahist(text);
    expect(rows.map((r) => r.ticker).sort()).toEqual(["ISAE4", "TAEE11", "UNIP6"]); // FIIs (BDI 12) ficam de fora
    const taee = rows.find((r) => r.ticker === "TAEE11")!;
    expect(taee.date.toISOString()).toBe("2026-12-04T00:00:00.000Z");
    expect(taee.close).toBe(39.15);
    expect(taee.open).toBe(39.68);
    expect(taee.volume).toBe(98309544);
    expect(taee.especi).toBe("UNT");
    expect(taee.isin).toBe("BRTAEECDAM10");
    expect(rows.find((r) => r.ticker === "ISAE4")!.especi).toBe("PN"); // "PN  EJ" -> PN
  });

  it("associa o tipo de ação do provento ao ticker", () => {
    const assets = [
      { ticker: "TAEE3", especi: "ON" },
      { ticker: "TAEE4", especi: "PN" },
      { ticker: "TAEE11", especi: "UNT" },
    ];
    expect(matchTypeStock("UNT", assets)).toBe("TAEE11");
    expect(matchTypeStock("PN", assets)).toBe("TAEE4");
    expect(matchTypeStock("PNB", [{ ticker: "UNIP6", especi: "PNB" }, { ticker: "UNIP3", especi: "ON" }])).toBe("UNIP6");
    expect(matchTypeStock("PN", [{ ticker: "UNIP6", especi: "PNB" }])).toBe("UNIP6");
    expect(matchTypeStock("PNA", [{ ticker: "X5", especi: "PNA" }, { ticker: "X6", especi: "PNB" }])).toBe("X5");
    expect(matchTypeStock("PN", [{ ticker: "X5", especi: "PNA" }, { ticker: "X6", especi: "PNB" }])).toBeNull();
  });

  it("mapeia a classificação setorial da B3 para os setores do app", () => {
    expect(mapB3Sector("Utilidade Pública / Energia Elétrica / Energia Elétrica")).toBe("Energia");
    expect(mapB3Sector("Financeiro / Intermediários Financeiros / Bancos")).toBe("Bancos");
    expect(mapB3Sector("Financeiro / Previdência e Seguros / Seguradoras")).toBe("Seguros");
    expect(mapB3Sector("Utilidade Pública / Água e Saneamento / Água e Saneamento")).toBe("Saneamento");
    expect(mapB3Sector("Comunicações / Telecomunicações / Telecomunicações")).toBe("Telecom");
    expect(mapB3Sector("Financeiro / Holdings Diversificadas / Holdings Diversificadas")).toBe("Holdings");
    expect(mapB3Sector("Materiais Básicos / Madeira e Papel / Papel e Celulose")).toBe("Madeira e Papel");
    expect(mapB3Sector(null)).toBeNull();
  });
});

import { historyTradingName } from "@/ingest/sources/b3Companies";
describe("nome de pregão para o histórico", () => {
  it("remove a barra e espaços extras", () => {
    expect(historyTradingName("KLABIN S/A  ")).toBe("KLABIN SA");
    expect(historyTradingName("TAESA       ")).toBe("TAESA");
  });
});

import { isShareSpec } from "@/ingest/sources/b3Parse";
import { checkHistoryAgainstRecent } from "@/ingest/jobs";
import { calDate } from "@/domain/dates";

describe("filtro de ações e checagem do histórico", () => {
  it("aceita ON/PN*/UNT e rejeita índice", () => {
    expect(["ON", "PN", "PNB", "PNC", "UNT"].every(isShareSpec)).toBe(true);
    expect(isShareSpec("IBO/")).toBe(false);
    expect(isShareSpec("CI")).toBe(false);
  });

  const ev = (y: number, m: number, v: number) => ({ comDate: calDate(y, m, 10), value: v });
  it("aceita quando há provento em comum", () => {
    expect(() => checkHistoryAgainstRecent([ev(2026, 5, 1)], [ev(2026, 5, 1)], "X")).not.toThrow();
  });
  it("aceita atraso curto da B3 (histórico termina antes dos recentes)", () => {
    expect(() => checkHistoryAgainstRecent([ev(2024, 4, 1)], [ev(2025, 12, 1)], "BRISANET")).not.toThrow();
  });
  it("rejeita histórico de outra empresa (sobreposição sem coincidência)", () => {
    expect(() => checkHistoryAgainstRecent([ev(2026, 6, 9)], [ev(2026, 5, 1)], "X")).toThrow(/não confere/);
  });
  it("rejeita histórico com lacuna grande", () => {
    expect(() => checkHistoryAgainstRecent([ev(2002, 6, 1)], [ev(2025, 12, 1)], "FRAS-LE")).toThrow(/incompleto/);
  });
});
