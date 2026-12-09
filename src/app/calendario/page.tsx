import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { getUserData } from "@/server/user-data";
import { todaySP } from "@/domain/dates";
import { quantityAt } from "@/domain/positions";
import { cumulativeMultiplier } from "@/domain/splits";
import { LoadingBody, PageBody, PageHeader } from "@/components/panel";
import { Calendar, type CalendarEvent } from "./client";

export const metadata = { title: "Calendário" };

async function Content() {
  await connection();
  const today = todaySP();
  const from = new Date(today.getTime() - 30 * 86_400_000);
  const to = new Date(today.getTime() + 365 * 86_400_000);
  const user = await getUserData();
  const items = user.items;
  const tickers = items.map((i) => i.ticker);
  const watched = new Set(tickers);
  const txs = user.transactions.filter((t) => watched.has(t.ticker)).map((t) => ({ ...t, date: new Date(t.date) }));
  const [divs, splits, assets] = await Promise.all([
    prisma.dividend.findMany({
      where: { ticker: { in: tickers }, OR: [{ comDate: { gte: from, lte: to } }, { paymentDate: { gte: from, lte: to } }] },
    }),
    prisma.split.findMany({ where: { ticker: { in: tickers } } }),
    prisma.asset.findMany({ where: { ticker: { in: tickers } }, include: { company: true } }),
  ]);
  const listBy = new Map(items.map((i) => [i.ticker, i.list]));
  const nameBy = new Map(assets.map((a) => [a.ticker, a.company?.name ?? a.shortName]));
  const trades = txs.map((t) => ({ date: t.date, ticker: t.ticker, side: t.side, quantity: t.quantity, price: t.price, fees: t.fees }));
  const events: CalendarEvent[] = [];
  for (const d of divs) {
    const sp = splits.filter((s) => s.ticker === d.ticker).map((s) => ({ comDate: s.comDate, multiplier: s.multiplier }));
    // Quantidade na base da época: posição na data-com convertida de volta (valor do provento é o da época).
    const qNow = quantityAt(d.ticker, trades, sp, d.comDate);
    const factor = cumulativeMultiplier(d.comDate, sp);
    const quantity = qNow / factor;
    const base = { ticker: d.ticker, company: nameBy.get(d.ticker) ?? d.ticker, list: listBy.get(d.ticker)!, type: d.type, value: d.value, quantity };
    if (d.comDate >= from && d.comDate <= to) events.push({ ...base, key: `c${d.id}`, date: d.comDate.toISOString(), kind: "COM", other: d.paymentDate?.toISOString() ?? null });
    if (d.paymentDate && d.paymentDate >= from && d.paymentDate <= to)
      events.push({ ...base, key: `p${d.id}`, date: d.paymentDate.toISOString(), kind: "PAGAMENTO", other: d.comDate.toISOString() });
  }
  events.sort((a, b) => a.date.localeCompare(b.date) || a.ticker.localeCompare(b.ticker));
  return <Calendar events={events} today={today.toISOString()} />;
}

export default function Page() {
  return (
    <>
      <PageHeader
        title="Calendário de proventos"
        description="Anúncios das ações da carteira e do radar: dos últimos 30 dias em diante. Compre até a data-com para ter direito ao provento. Valores brutos."
      />
      <PageBody>
        <Suspense fallback={<LoadingBody />}>
          <Content />
        </Suspense>
      </PageBody>
    </>
  );
}
