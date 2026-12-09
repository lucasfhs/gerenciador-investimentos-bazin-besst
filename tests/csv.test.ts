import { describe, expect, it } from "vitest";
import { parseDateInput, parseLocaleNumber, parseTradesCsv } from "@/domain/csv";

describe("CSV de operações", () => {
  it("lê formato pt-BR com ; e colunas opcionais", () => {
    const r = parseTradesCsv("data;ticker;operacao;quantidade;preco;taxas;nota\n15/03/2024;taee11;compra;100;35,20;4,90;corretora X\n2024-04-01;BBAS3F;V;10;1.234,50;;\n", "2026-12-08");
    expect(r.errors).toEqual([]);
    expect(r.trades).toEqual([
      { line: 2, date: "2024-03-15", ticker: "TAEE11", side: "COMPRA", quantity: 100, price: 35.2, fees: 4.9, note: "corretora X" },
      { line: 3, date: "2024-04-01", ticker: "BBAS3", side: "VENDA", quantity: 10, price: 1234.5, fees: 0, note: "" },
    ]);
  });
  it("aceita vírgula como separador e ordem livre; sem coluna de operação = compra", () => {
    const r = parseTradesCsv("Ticker,Quantidade,Preço,Data\nITSA4,50,10.5,01/02/2025", "2026-12-08");
    expect(r.trades[0]).toMatchObject({ ticker: "ITSA4", quantity: 50, price: 10.5, side: "COMPRA", date: "2025-02-01" });
  });
  it("relata erros linha a linha", () => {
    const r = parseTradesCsv("data;ticker;quantidade;preco\n31/02/2024;TAEE11;10;30\n01/01/2024;XX;0;-1\n01/01/2030;TAEE11;1;1", "2026-12-08");
    expect(r.trades).toHaveLength(0);
    expect(r.errors.map((e) => e.line)).toEqual([2, 3, 4]);
    expect(r.errors[0].message).toMatch(/data inválida/);
    expect(r.errors[1].message).toMatch(/ticker inválido.*quantidade.*preço/);
    expect(r.errors[2].message).toMatch(/futuro/);
  });
  it("cabeçalho incompleto", () => {
    expect(parseTradesCsv("data;ticker\n", "2026-12-08").errors[0].message).toMatch(/quantidade, preco/);
  });
  it("números e datas", () => {
    expect(parseLocaleNumber("R$ 1.234,56")).toBeCloseTo(1234.56);
    expect(parseLocaleNumber("1.000")).toBe(1000);
    expect(parseLocaleNumber("12.5")).toBe(12.5);
    expect(parseLocaleNumber("abc")).toBeNull();
    expect(parseDateInput("29/02/2024")).toBe("2024-02-29");
    expect(parseDateInput("29/02/2023")).toBeNull();
  });
});
