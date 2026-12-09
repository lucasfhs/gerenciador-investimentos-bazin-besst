"use server";

/**
 * Mutações da interface. App local e de uso pessoal (sem login): ainda assim toda entrada é validada.
 * Mudanças que afetam indicadores recalculam os snapshots antes de atualizar a tela.
 * Na versão demo (DEMO_MODE) as mesmas mudanças vão para o cookie do visitante, nunca para o banco.
 */
import { refresh } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { recomputeSnapshots } from "@/server/metrics";
import { parseDateInput, parseLocaleNumber, parseTradesCsv } from "@/domain/csv";
import { computePosition } from "@/domain/positions";
import { todaySP } from "@/domain/dates";
import { DEMO_MODE, DEMO_UNAVAILABLE } from "@/lib/demo";
import { clearDemoState, DEMO_PROFILE_ID_START, getUserData, mutateDemoState, type UserData } from "@/server/user-data";

export type ActionResult = { ok: true; message?: string } | { ok: false, error: string };

const ticker = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{4,6}$/, "ticker inválido");
const sectorName = z.string().trim().min(1, "setor vazio").max(60);
/** "6,5" ou "6.5" (em %) -> 0.065 */
const percent = z
  .union([z.string(), z.number()])
  .transform((v) => Number(String(v).replace(",", ".").trim()) / 100)
  .refine((n) => Number.isFinite(n) && n >= 0 && n <= 1, "percentual deve estar entre 0 e 100");

function fail(e: unknown): ActionResult {
  if (e instanceof z.ZodError) return { ok: false, error: e.issues.map((i) => i.message).join("; ") };
  return { ok: false, error: e instanceof Error ? e.message : String(e) };
}

// ---------- Carteira e radar ----------

export async function addToList(rawTicker: string, list: "CARTEIRA" | "RADAR"): Promise<ActionResult> {
  try {
    const t = ticker.parse(rawTicker);
    const asset = await prisma.asset.findUnique({ where: { ticker: t }, include: { company: true } });
    if (!asset) return { ok: false, error: `${t} não encontrado no banco` };
    const sector = asset.company?.sectorManual ?? asset.company?.sector ?? "Sem setor";
    if (DEMO_MODE) {
      await mutateDemoState((d) => {
        const item = d.items.find((i) => i.ticker === t);
        if (item) item.list = list;
        else d.items.push({ ticker: t, list, sector, thesis: "", manualWeight: null, addedAt: new Date().toISOString() });
      });
    } else await prisma.portfolioItem.upsert({ where: { ticker: t }, create: { ticker: t, list, sector }, update: { list } });
    refresh();
    return { ok: true, message: `${t} adicionada ${list === "CARTEIRA" ? "à carteira" : "ao radar"}` };
  } catch (e) {
    return fail(e);
  }
}

export async function removeFromLists(rawTicker: string): Promise<ActionResult> {
  try {
    const t = ticker.parse(rawTicker);
    if (DEMO_MODE) await mutateDemoState((d) => void (d.items = d.items.filter((i) => i.ticker !== t)));
    else await prisma.portfolioItem.delete({ where: { ticker: t } });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function updateItem(input: {
  ticker: string;
  thesis?: string;
  sector?: string;
  manualWeight?: string | null; // % dentro do setor; "" = automático
}): Promise<ActionResult> {
  try {
    const t = ticker.parse(input.ticker);
    const data: { thesis?: string; sector?: string; manualWeight?: number | null } = {};
    if (input.thesis !== undefined) data.thesis = z.string().max(5000).parse(input.thesis);
    if (input.sector !== undefined) data.sector = sectorName.parse(input.sector);
    if (input.manualWeight !== undefined) {
      data.manualWeight = input.manualWeight === null || input.manualWeight.trim() === "" ? null : percent.parse(input.manualWeight);
    }
    if (DEMO_MODE) {
      await mutateDemoState((d) => {
        const item = d.items.find((i) => i.ticker === t);
        if (!item) throw new Error(`${t} não está na carteira nem no radar`);
        Object.assign(item, data);
      });
    } else await prisma.portfolioItem.update({ where: { ticker: t }, data });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function upsertSectorTarget(input: { sector: string; weight: string; splitMode: "EQUAL" | "MANUAL" }): Promise<ActionResult> {
  try {
    const sector = sectorName.parse(input.sector);
    const weight = percent.parse(input.weight);
    const splitMode = z.enum(["EQUAL", "MANUAL"]).parse(input.splitMode);
    if (DEMO_MODE) {
      await mutateDemoState((d) => {
        const target = d.targets.find((x) => x.sector === sector);
        if (target) Object.assign(target, { weight, splitMode });
        else d.targets.push({ sector, weight, splitMode });
      });
    } else await prisma.sectorTarget.upsert({ where: { sector }, create: { sector, weight, splitMode }, update: { weight, splitMode } });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteSectorTarget(sector: string): Promise<ActionResult> {
  try {
    const s = sectorName.parse(sector);
    const used = (await getUserData()).items.filter((i) => i.sector === s && i.list === "CARTEIRA").length;
    if (used > 0) return { ok: false, error: `Ainda há ${used} ação(ões) da carteira em "${s}"` };
    if (DEMO_MODE) await mutateDemoState((d) => void (d.targets = d.targets.filter((x) => x.sector !== s)));
    else await prisma.sectorTarget.delete({ where: { sector: s } });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------- Perfis de estratégia ----------

const profileSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().trim().min(1).max(60),
  minYield: percent.refine((n) => n > 0, "yield mínimo deve ser maior que zero"),
  years: z.union([z.literal(3), z.literal(5), z.literal(10)]),
  excludeExtraordinary: z.boolean(),
  extraordinaryFactor: z
    .union([z.string(), z.number()])
    .transform((v) => Number(String(v).replace(",", ".")))
    .refine((n) => Number.isFinite(n) && n >= 1 && n <= 20, "fator de extraordinário entre 1 e 20"),
  nearThreshold: percent,
  perennialSectors: z.array(sectorName),
  sectorYields: z.record(z.string(), z.string()),
  scoreWeights: z.record(z.enum(["dy", "consistency", "payout", "roe", "debt", "margin"]), z.number().min(0).max(100)).optional(),
});

export async function saveProfile(raw: z.input<typeof profileSchema>): Promise<ActionResult> {
  try {
    const p = profileSchema.parse(raw);
    const sectorYields: Record<string, number> = {};
    for (const [sector, v] of Object.entries(p.sectorYields)) {
      if (v.trim() === "") continue;
      const y = percent.parse(v);
      if (y > 0) sectorYields[sector] = y;
    }
    const data = {
      name: p.name,
      minYield: p.minYield,
      years: p.years,
      excludeExtraordinary: p.excludeExtraordinary,
      extraordinaryFactor: p.extraordinaryFactor,
      nearThreshold: p.nearThreshold,
      perennialSectors: JSON.stringify(p.perennialSectors),
      sectorYields: JSON.stringify(sectorYields),
      ...(p.scoreWeights ? { scoreWeights: JSON.stringify(p.scoreWeights) } : {}),
    };
    if (DEMO_MODE) {
      // Indicadores do perfil alterado são calculados sob demanda (ver snapshotsFor).
      await mutateDemoState((d) => {
        if (d.profiles.some((x) => x.id !== p.id && x.name === p.name)) throw new Error(`Já existe um perfil "${p.name}"`);
        const row = d.profiles.find((x) => x.id === p.id);
        if (!row) throw new Error("Perfil não encontrado");
        Object.assign(row, data);
      });
    } else {
      await prisma.strategyProfile.update({ where: { id: p.id }, data });
      await recomputeSnapshots();
    }
    refresh();
    return { ok: true, message: "Perfil salvo e indicadores recalculados" };
  } catch (e) {
    return fail(e);
  }
}

export async function activateProfile(id: number): Promise<ActionResult> {
  try {
    if (DEMO_MODE) {
      await mutateDemoState((d) => {
        if (!d.profiles.some((x) => x.id === id)) throw new Error("Perfil não encontrado");
        for (const x of d.profiles) x.active = x.id === id;
      });
    } else {
      await prisma.$transaction([
        prisma.strategyProfile.updateMany({ data: { active: false } }),
        prisma.strategyProfile.update({ where: { id }, data: { active: true } }),
      ]);
    }
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function duplicateProfile(id: number): Promise<ActionResult> {
  try {
    const profiles = (await getUserData()).profiles;
    const p = profiles.find((x) => x.id === id);
    if (!p) return { ok: false, error: "Perfil não encontrado" };
    let name = `${p.name} (cópia)`;
    for (let i = 2; profiles.some((x) => x.name === name); i++) name = `${p.name} (cópia ${i})`;
    const { id: _id, active: _active, ...rest } = p;
    void _id;
    void _active;
    if (DEMO_MODE) {
      await mutateDemoState((d) => {
        const nextId = Math.max(DEMO_PROFILE_ID_START - 1, ...d.profiles.map((x) => x.id)) + 1;
        d.profiles.push({ ...rest, id: nextId, name, active: false });
      });
    } else {
      await prisma.strategyProfile.create({ data: { ...rest, name, active: false } });
      await recomputeSnapshots();
    }
    refresh();
    return { ok: true, message: `Criado "${name}"` };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteProfile(id: number): Promise<ActionResult> {
  try {
    const p = (await getUserData()).profiles.find((x) => x.id === id);
    if (!p) return { ok: false, error: "Perfil não encontrado" };
    if (p.active) return { ok: false, error: "Ative outro perfil antes de excluir este" };
    if (DEMO_MODE) await mutateDemoState((d) => void (d.profiles = d.profiles.filter((x) => x.id !== id)));
    else await prisma.strategyProfile.delete({ where: { id } });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------- Correções manuais ----------

export async function setSectorManual(companyCode: string, sector: string | null): Promise<ActionResult> {
  // Correção de dado de mercado (vale para todos): fora da versão demo.
  if (DEMO_MODE) return { ok: false, error: DEMO_UNAVAILABLE };
  try {
    const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{4}$/).parse(companyCode);
    const value = sector === null || sector.trim() === "" ? null : sectorName.parse(sector);
    await prisma.company.update({ where: { code }, data: { sectorManual: value } });
    await recomputeSnapshots();
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Decisão manual sobre um provento: true = extraordinário, false = normal, null = automático. */
export async function setExtraordinary(dividendId: number, value: boolean | null): Promise<ActionResult> {
  if (DEMO_MODE) return { ok: false, error: DEMO_UNAVAILABLE };
  try {
    const id = z.number().int().positive().parse(dividendId);
    const d = await prisma.dividend.findUniqueOrThrow({ where: { id } });
    // Aplica a todos os proventos do mesmo papel na mesma data-com (a distribuição é avaliada junta).
    await prisma.dividend.updateMany({ where: { ticker: d.ticker, comDate: d.comDate }, data: { extraordinaryManual: value } });
    await recomputeSnapshots();
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------- Fase 4: operações, importação e IR ----------

const decimal = z
  .union([z.string(), z.number()])
  .transform((v) => (typeof v === "number" ? v : parseLocaleNumber(v)))
  .refine((n): n is number => n !== null && Number.isFinite(n), "número inválido");

const tradeSchema = z.object({
  date: z.string().transform((v, ctx) => {
    const d = parseDateInput(v);
    if (!d) ctx.addIssue({ code: "custom", message: "data inválida (use dd/mm/aaaa)" });
    return d ?? "";
  }),
  ticker,
  side: z.enum(["COMPRA", "VENDA"]),
  quantity: decimal.refine((n) => n > 0, "quantidade deve ser maior que zero"),
  price: decimal.refine((n) => n > 0, "preço deve ser maior que zero"),
  fees: decimal.refine((n) => n >= 0, "taxas não podem ser negativas"),
  note: z.string().max(200).default(""),
});

/** Confere, dentro da transação, que nenhuma venda deixa posição negativa. */
async function assertPositions(tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0], tickers: string[]) {
  for (const t of new Set(tickers)) {
    const [trades, splits] = await Promise.all([tx.transaction.findMany({ where: { ticker: t } }), tx.split.findMany({ where: { ticker: t } })]);
    computePosition(
      t,
      trades.map((x) => ({ date: x.date, ticker: x.ticker, side: x.side as "COMPRA" | "VENDA", quantity: x.quantity, price: x.price, fees: x.fees })),
      splits.map((s) => ({ comDate: s.comDate, multiplier: s.multiplier })),
    );
  }
}

/** Mesma checagem de `assertPositions`, sobre as operações do estado da demo. */
async function assertDemoPositions(d: UserData, tickers: string[]) {
  for (const t of new Set(tickers)) {
    const splits = await prisma.split.findMany({ where: { ticker: t } });
    computePosition(
      t,
      d.transactions.filter((x) => x.ticker === t).map((x) => ({ date: new Date(x.date), ticker: x.ticker, side: x.side, quantity: x.quantity, price: x.price, fees: x.fees })),
      splits.map((s) => ({ comDate: s.comDate, multiplier: s.multiplier })),
    );
  }
}

function nextTxId(d: UserData) {
  return d.transactions.reduce((m, t) => Math.max(m, t.id), 0) + 1;
}

async function assertKnownTickers(tickers: string[]) {
  const found = await prisma.asset.findMany({ where: { ticker: { in: [...new Set(tickers)] } }, select: { ticker: true } });
  const known = new Set(found.map((f) => f.ticker));
  const unknown = [...new Set(tickers)].filter((t) => !known.has(t));
  if (unknown.length) throw new Error(`Ticker(s) sem cotação na base: ${unknown.join(", ")}`);
}

export async function addTransaction(raw: z.input<typeof tradeSchema>): Promise<ActionResult> {
  try {
    const t = tradeSchema.parse(raw);
    if (t.date > todaySP().toISOString().slice(0, 10)) return { ok: false, error: "data no futuro" };
    await assertKnownTickers([t.ticker]);
    if (DEMO_MODE) {
      await mutateDemoState(async (d) => {
        d.transactions.push({ id: nextTxId(d), date: `${t.date}T00:00:00.000Z`, ticker: t.ticker, side: t.side, quantity: t.quantity, price: t.price, fees: t.fees, note: t.note });
        await assertDemoPositions(d, [t.ticker]);
      });
    } else {
      await prisma.$transaction(async (tx) => {
        await tx.transaction.create({ data: { date: new Date(`${t.date}T00:00:00Z`), ticker: t.ticker, side: t.side, quantity: t.quantity, price: t.price, fees: t.fees, note: t.note } });
        await assertPositions(tx, [t.ticker]);
      });
    }
    refresh();
    return { ok: true, message: `${t.side === "COMPRA" ? "Compra" : "Venda"} de ${t.ticker} registrada` };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteTransaction(id: number): Promise<ActionResult> {
  try {
    if (DEMO_MODE) {
      await mutateDemoState(async (d) => {
        const t = d.transactions.find((x) => x.id === id);
        if (!t) throw new Error("Operação não encontrada");
        d.transactions = d.transactions.filter((x) => x.id !== id);
        await assertDemoPositions(d, [t.ticker]);
      });
    } else {
      await prisma.$transaction(async (tx) => {
        const t = await tx.transaction.delete({ where: { id } });
        await assertPositions(tx, [t.ticker]);
      });
    }
    refresh();
    return { ok: true, message: "Operação excluída" };
  } catch (e) {
    return fail(e);
  }
}

/** Importa o CSV inteiro ou nada: qualquer linha com erro cancela a importação. */
export async function importTransactions(text: string): Promise<ActionResult> {
  try {
    if (text.length > 2_000_000) return { ok: false, error: "Arquivo grande demais (máx. 2 MB)" };
    const { trades, errors } = parseTradesCsv(text, todaySP().toISOString().slice(0, 10));
    if (errors.length) return { ok: false, error: `${errors.length} linha(s) com erro; nada foi importado` };
    if (!trades.length) return { ok: false, error: "Nenhuma operação no arquivo" };
    await assertKnownTickers(trades.map((t) => t.ticker));
    if (DEMO_MODE) {
      await mutateDemoState(async (d) => {
        for (const t of trades)
          d.transactions.push({ id: nextTxId(d), date: `${t.date}T00:00:00.000Z`, ticker: t.ticker, side: t.side, quantity: t.quantity, price: t.price, fees: t.fees, note: t.note });
        await assertDemoPositions(d, trades.map((t) => t.ticker));
      });
    } else {
      await prisma.$transaction(async (tx) => {
        await tx.transaction.createMany({
          data: trades.map((t) => ({ date: new Date(`${t.date}T00:00:00Z`), ticker: t.ticker, side: t.side, quantity: t.quantity, price: t.price, fees: t.fees, note: t.note })),
        });
        await assertPositions(tx, trades.map((t) => t.ticker));
      });
    }
    refresh();
    return { ok: true, message: `${trades.length} operação(ões) importada(s)` };
  } catch (e) {
    return fail(e);
  }
}

export async function saveTaxRates(raw: Record<string, string>): Promise<ActionResult> {
  try {
    const rates: Record<string, number> = {};
    for (const k of ["DIVIDENDO", "JCP", "RENDIMENTO", "OUTRO"]) rates[k] = percent.parse(raw[k] ?? "0");
    if (DEMO_MODE) await mutateDemoState((d) => void (d.taxRates = rates as UserData["taxRates"]));
    else await prisma.setting.upsert({ where: { key: "taxRates" }, create: { key: "taxRates", value: JSON.stringify(rates) }, update: { value: JSON.stringify(rates) } });
    refresh();
    return { ok: true, message: "Alíquotas salvas" };
  } catch (e) {
    return fail(e);
  }
}

// ---------- Fase 5: alertas ----------

export async function markAlertsRead(ids: number[] | "all"): Promise<ActionResult> {
  try {
    if (DEMO_MODE) {
      const all = ids === "all" ? (await prisma.alert.findMany({ select: { id: true } })).map((a) => a.id) : ids;
      await mutateDemoState((d) => void (d.readAlerts = [...new Set([...d.readAlerts, ...all])]));
    } else await prisma.alert.updateMany({ where: ids === "all" ? { read: false } : { id: { in: ids } }, data: { read: true } });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------- Versão demo ----------

/** Apaga as alterações do visitante: volta à carteira e às operações de exemplo da demo. */
export async function resetDemo(): Promise<ActionResult> {
  if (!DEMO_MODE) return { ok: false, error: "Só existe na versão demo" };
  await clearDemoState();
  refresh();
  return { ok: true, message: "Demo restaurada" };
}
