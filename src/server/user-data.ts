/**
 * Dados do usuário (perfis, carteira/radar, pesos por setor, operações, IR e alertas lidos).
 *
 * Modo normal: banco local. Versão demo: cookie do visitante; sem cookie, o padrão que vem no banco
 * da demo (carteira do seed + operações de exemplo). Dados de mercado nunca passam por aqui.
 */
import { cache } from "react";
import { cookies } from "next/headers";
import { cacheLife } from "next/cache";
import { prisma } from "@/lib/db";
import { DEMO_MODE } from "@/lib/demo";
import { DEMO_MAX_CHUNKS, decodeDemoState, encodeDemoState } from "@/lib/demo-codec";
import type { TaxRates } from "@/domain/positions";
import { computeSnapshotRows, loadMarketData, type ProfileParams, type SnapshotRow } from "./metrics";

export interface ProfileRow extends ProfileParams {
  name: string;
  active: boolean;
  perennialSectors: string; // JSON string[]
}
export interface ItemRow {
  ticker: string;
  list: "CARTEIRA" | "RADAR";
  sector: string;
  thesis: string;
  manualWeight: number | null;
  addedAt: string; // ISO
}
export interface TargetRow {
  sector: string;
  weight: number;
  splitMode: "EQUAL" | "MANUAL";
}
export interface TxRow {
  id: number;
  date: string; // ISO (pregão, meia-noite UTC)
  ticker: string;
  side: "COMPRA" | "VENDA";
  quantity: number;
  price: number;
  fees: number;
  note: string;
}
export interface UserData {
  v: 1;
  profiles: ProfileRow[];
  items: ItemRow[];
  targets: TargetRow[];
  transactions: TxRow[];
  taxRates: TaxRates | null;
  /** Alertas marcados como lidos (ids da tabela Alert). */
  readAlerts: number[];
}

/** Perfis criados pelo visitante da demo ganham ids a partir daqui (não colidem com os do banco). */
export const DEMO_PROFILE_ID_START = 10_000;
const COOKIE = "demo-state";

async function loadFromDb(): Promise<UserData> {
  const [profiles, items, targets, txs, tax, read] = await Promise.all([
    prisma.strategyProfile.findMany({ orderBy: { id: "asc" } }),
    prisma.portfolioItem.findMany({ orderBy: [{ sector: "asc" }, { ticker: "asc" }] }),
    prisma.sectorTarget.findMany({ orderBy: { weight: "desc" } }),
    prisma.transaction.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }] }),
    prisma.setting.findUnique({ where: { key: "taxRates" } }),
    prisma.alert.findMany({ where: { read: true }, select: { id: true } }),
  ]);
  return {
    v: 1,
    profiles: profiles.map(({ id, name, active, minYield, sectorYields, years, excludeExtraordinary, extraordinaryFactor, nearThreshold, perennialSectors, scoreWeights }) => ({
      id, name, active, minYield, sectorYields, years, excludeExtraordinary, extraordinaryFactor, nearThreshold, perennialSectors, scoreWeights,
    })),
    items: items.map((i) => ({ ticker: i.ticker, list: i.list as ItemRow["list"], sector: i.sector, thesis: i.thesis, manualWeight: i.manualWeight, addedAt: i.addedAt.toISOString() })),
    targets: targets.map((t) => ({ sector: t.sector, weight: t.weight, splitMode: t.splitMode as TargetRow["splitMode"] })),
    transactions: txs.map((t) => ({ id: t.id, date: t.date.toISOString(), ticker: t.ticker, side: t.side as TxRow["side"], quantity: t.quantity, price: t.price, fees: t.fees, note: t.note })),
    taxRates: tax ? (JSON.parse(tax.value) as TaxRates) : null,
    readAlerts: read.map((r) => r.id),
  };
}

async function readDemoCookie(): Promise<UserData | null> {
  const jar = await cookies();
  const chunks = Array.from({ length: DEMO_MAX_CHUNKS }, (_, i) => jar.get(`${COOKIE}.${i}`)?.value);
  const state = decodeDemoState<UserData>(chunks);
  return state && state.v === 1 && Array.isArray(state.profiles) && state.profiles.length > 0 ? state : null;
}

/** Uma leitura por requisição (as telas chamam várias consultas que dependem destes dados). */
export const getUserData = cache(async (): Promise<UserData> => {
  if (DEMO_MODE) return (await readDemoCookie()) ?? (await loadFromDb());
  return loadFromDb();
});

/** Versão demo: grava o estado do visitante no cookie (lança DemoLimitError se passar do limite). */
export async function saveDemoState(state: UserData): Promise<void> {
  const chunks = encodeDemoState(state);
  const jar = await cookies();
  const opts = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 400 * 86_400 };
  chunks.forEach((value, i) => jar.set(`${COOKIE}.${i}`, value, opts));
  for (let i = chunks.length; i < DEMO_MAX_CHUNKS; i++) if (jar.has(`${COOKIE}.${i}`)) jar.delete(`${COOKIE}.${i}`);
}

/** Lê o estado atual, aplica a mudança e grava no cookie. Só na versão demo. */
export async function mutateDemoState(fn: (d: UserData) => void | Promise<void>): Promise<void> {
  const current = structuredClone(await getUserData());
  await fn(current);
  await saveDemoState(current);
}

export async function clearDemoState(): Promise<void> {
  const jar = await cookies();
  for (let i = 0; i < DEMO_MAX_CHUNKS; i++) if (jar.has(`${COOKIE}.${i}`)) jar.delete(`${COOKIE}.${i}`);
}

export function activeProfileRow(d: UserData): ProfileRow | null {
  return d.profiles.find((p) => p.active) ?? d.profiles[0] ?? null;
}

// ---------- Indicadores por perfil ----------

function stableJson(s: string): string {
  try {
    const o = JSON.parse(s) as Record<string, unknown>;
    return JSON.stringify(Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b))));
  } catch {
    return "{}";
  }
}

/** Chave do cálculo: só o que muda os indicadores (nome e setores perenes não entram). */
export function profileCalcKey(p: ProfileParams): string {
  return JSON.stringify({
    minYield: p.minYield,
    sectorYields: stableJson(p.sectorYields),
    years: p.years,
    excludeExtraordinary: p.excludeExtraordinary,
    extraordinaryFactor: p.extraordinaryFactor,
    nearThreshold: p.nearThreshold,
    scoreWeights: stableJson(p.scoreWeights),
  });
}

/** Perfil do visitante sem equivalente no banco: calcula em memória, uma vez por combinação de parâmetros. */
async function computedSnapshots(key: string): Promise<SnapshotRow[]> {
  "use cache";
  cacheLife("days");
  const params = JSON.parse(key) as Omit<ProfileParams, "id">;
  return computeSnapshotRows(await loadMarketData(), [{ id: 0, ...params }]);
}

/** Snapshots do perfil: do banco (perfis gravados) ou calculados (perfis alterados na demo). */
export async function snapshotsFor(profile: ProfileParams, tickers?: string[]): Promise<SnapshotRow[]> {
  const filter = tickers ? { ticker: { in: tickers } } : {};
  if (!DEMO_MODE) return prisma.metricSnapshot.findMany({ where: { profileId: profile.id, ...filter } });
  const key = profileCalcKey(profile);
  const stored = (await prisma.strategyProfile.findMany()).find((p) => profileCalcKey(p) === key);
  if (stored) return prisma.metricSnapshot.findMany({ where: { profileId: stored.id, ...filter } });
  const rows = await computedSnapshots(key);
  const wanted = tickers ? new Set(tickers) : null;
  return rows.filter((r) => !wanted || wanted.has(r.ticker)).map((r) => ({ ...r, profileId: profile.id }));
}

// ---------- Alertas ----------

/** Alertas gerados na ingestão, com o "lido" do usuário (na demo, guardado no cookie do visitante). */
export async function getAlerts(opts: { unreadOnly?: boolean; take?: number } = {}) {
  const read = new Set((await getUserData()).readAlerts);
  const all = await prisma.alert.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }] });
  const rows = all.map((a) => ({ ...a, read: a.read || read.has(a.id) })).filter((a) => !opts.unreadOnly || !a.read);
  return opts.take ? rows.slice(0, opts.take) : rows;
}
