import { Suspense } from "react";
import { connection } from "next/server";
import { getActiveProfile } from "@/server/queries";
import { getInvestments } from "@/server/investments";
import { LoadingBody, PageBody, PageHeader } from "@/components/panel";
import { Simulator } from "./client";

export const metadata = { title: "Simulador" };

async function Content() {
  await connection();
  const profile = await getActiveProfile();
  if (!profile) return <p>Sem perfil de estratégia.</p>;
  const inv = await getInvestments(profile);
  return (
    <Simulator
      defaults={{
        initial: Math.round(inv.totals.marketValue),
        dy: profile.minYield,
        tax: inv.taxes.DIVIDENDO ?? 0,
        startYear: Number(inv.today.slice(0, 4)),
      }}
    />
  );
}

export default function Page() {
  return (
    <>
      <PageHeader title="Simulador bola de neve" description="Quanto o patrimônio e a renda passiva crescem com aportes mensais e proventos reinvestidos." />
      <PageBody>
        <Suspense fallback={<LoadingBody />}>
          <Content />
        </Suspense>
      </PageBody>
    </>
  );
}
