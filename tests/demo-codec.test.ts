import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { DEMO_CHUNK_SIZE, DEMO_MAX_CHUNKS, DemoLimitError, decodeDemoState, encodeDemoState } from "@/lib/demo-codec";

const state = {
  v: 1,
  profiles: [{ id: 1, name: "Bazin 6%", active: true, minYield: 0.06, sectorYields: "{}", scoreWeights: "{}" }],
  items: [{ ticker: "TAEE11", list: "CARTEIRA", sector: "Energia", thesis: "Taesa", manualWeight: null, addedAt: "2026-12-08T00:00:00.000Z" }],
  transactions: [{ id: 1, date: "2023-12-28T00:00:00.000Z", ticker: "TAEE11", side: "COMPRA", quantity: 100, price: 38.38, fees: 0, note: "ação" }],
  taxRates: null,
  readAlerts: [],
};

describe("estado da demo no cookie", () => {
  it("ida e volta preserva o estado, inclusive acentos", () => {
    const chunks = encodeDemoState(state);
    expect(chunks.length).toBe(1);
    expect(chunks[0]).toMatch(/^[A-Za-z0-9_-]+$/); // base64url: seguro em cookie
    expect(decodeDemoState(chunks)).toEqual(state);
  });

  it("divide em partes e junta na ordem", () => {
    // Texto incompressível força várias partes.
    const noise = randomBytes(6000).toString("base64");
    const big = { ...state, items: [{ ...state.items[0], thesis: noise }] };
    const chunks = encodeDemoState(big);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.length <= DEMO_CHUNK_SIZE)).toBe(true);
    expect(decodeDemoState([...chunks, undefined])).toEqual(big);
  });

  it("recusa estado acima do limite", () => {
    const noise = randomBytes(DEMO_CHUNK_SIZE * DEMO_MAX_CHUNKS).toString("base64");
    expect(() => encodeDemoState({ ...state, note: noise })).toThrow(DemoLimitError);
  });

  it("cookie ausente ou corrompido vira null (volta ao padrão)", () => {
    expect(decodeDemoState([])).toBeNull();
    expect(decodeDemoState([undefined])).toBeNull();
    expect(decodeDemoState(["isso-nao-e-deflate"])).toBeNull();
  });
});
