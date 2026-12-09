import { Suspense } from "react";
import { connection } from "next/server";
import { getActiveProfile, getPortfolio } from "@/server/queries";
import { getInvestments } from "@/server/investments";
import { LoadingBody, PageBody, PageHeader } from "@/components/panel";
import type { RebalanceCandidate } from "@/domain/rebalance";
import { AporteCalculator } from "./client";

export const metadata = { title: "Aporte" };

async function Content() {
  await connection();
  const profile = await getActiveProfile();
  if (!profile) return <p>Sem perfil de estratégia.</p>;
  const [portfolio, inv] = await Promise.all([getPortfolio(profile), getInvestments(profile)]);
  const valueBy = new Map(inv.positions.map((p) => [p.ticker, p.marketValue ?? 0]));
  const candidates: RebalanceCandidate[] = portfolio.rows
    .filter((r) => r.list === "CARTEIRA")
    .map((r) => ({
      ticker: r.ticker,
      price: r.snapshot?.price ?? null,
      ceiling: r.snapshot?.ceilingPrice ?? null,
      margin: r.snapshot?.margin ?? null,
      signal: r.snapshot?.signal ?? null,
      targetWeight: r.targetWeight,
      currentValue: valueBy.get(r.ticker) ?? 0,
    }));
  const thisMonth = inv.today.slice(0, 7);
  const monthDividends = inv.received
    .filter((r) => r.payDate.toISOString().slice(0, 7) === thisMonth && r.payDate.toISOString() <= inv.today)
    .reduce((a, r) => a + r.net, 0);
  return <AporteCalculator candidates={candidates} monthDividends={monthDividends} hasPositions={inv.positions.some((p) => p.quantity > 0)} />;
}

export default function Page() {
  return (
    <>
      <PageHeader title="Aporte do mês" description="Quanto comprar de cada ação para aproximar a carteira dos pesos-alvo, só com ações abaixo do preço-teto." />
      <PageBody>
        <Suspense fallback={<LoadingBody />}>
          <Content />
        </Suspense>
      </PageBody>
    </>
  );
}
