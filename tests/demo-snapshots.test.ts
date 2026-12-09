/**
 * O cálculo em memória (perfis alterados na versão demo) é o mesmo da ingestão: para os perfis
 * gravados no banco da demo, computeSnapshotRows reproduz exatamente os snapshots armazenados.
 */
import path from "node:path";
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const demoDb = path.resolve(__dirname, "../demo/demo.db");

describe.skipIf(!existsSync(demoDb))("indicadores sob demanda (demo)", () => {
  let prisma: typeof import("@/lib/db").prisma;
  let metrics: typeof import("@/server/metrics");

  beforeAll(async () => {
    process.env.DEMO_MODE = "1"; // abre demo/demo.db só para leitura
    ({ prisma } = await import("@/lib/db"));
    metrics = await import("@/server/metrics");
  });
  afterAll(async () => {
    await prisma?.$disconnect();
    delete process.env.DEMO_MODE;
  });

  it("bate com os snapshots gravados para cada perfil", async () => {
    const profiles = await prisma.strategyProfile.findMany();
    expect(profiles.length).toBeGreaterThan(0);
    const market = await metrics.loadMarketData();
    for (const profile of profiles) {
      const computed = metrics.computeSnapshotRows(market, [profile]);
      const stored = await prisma.metricSnapshot.findMany({ where: { profileId: profile.id } });
      expect(computed.length).toBe(stored.length);
      const byTicker = new Map(stored.map((s) => [s.ticker, s]));
      for (const row of computed) {
        const s = byTicker.get(row.ticker)!;
        const { computedAt: _a, ...c } = row;
        const { computedAt: _b, ...st } = s;
        void _a;
        void _b;
        expect(c, row.ticker).toEqual(st);
      }
    }
  }, 60_000);

  it("perfil alterado muda o teto proporcionalmente ao yield mínimo", async () => {
    const [p] = await prisma.strategyProfile.findMany({ where: { name: "Bazin 6%" } });
    const market = await metrics.loadMarketData();
    const at6 = metrics.computeSnapshotRows(market, [p]).find((r) => r.ticker === "TAEE11")!;
    const at8 = metrics.computeSnapshotRows(market, [{ ...p, minYield: 0.08 }]).find((r) => r.ticker === "TAEE11")!;
    expect(at6.ceilingPrice).not.toBeNull();
    expect(at8.ceilingPrice!).toBeCloseTo((at6.ceilingPrice! * 0.06) / 0.08, 6);
  }, 60_000);
});
