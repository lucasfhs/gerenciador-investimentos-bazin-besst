import { Suspense } from "react";
import { connection } from "next/server";
import { getActiveProfile, getKnownSectors, getPortfolio } from "@/server/queries";
import { LoadingBody, PageBody, PageHeader } from "@/components/panel";
import { PortfolioView } from "./client";

export const metadata = { title: "Carteira perene" };

async function Content() {
  await connection();
  const profile = await getActiveProfile();
  if (!profile) return <p>Sem perfil de estratégia. Rode <code>npm run setup</code>.</p>;
  const [data, sectors] = await Promise.all([getPortfolio(profile), getKnownSectors()]);
  return <PortfolioView {...data} profileName={profile.name} knownSectors={sectors} />;
}

export default function Page() {
  return (
    <>
      <PageHeader title="Carteira perene" description="Pesos-alvo por setor e por ação, teses e o radar. O peso atual vem das suas operações em Meus investimentos." />
      <PageBody>
        <Suspense fallback={<LoadingBody cards={0} />}>
          <Content />
        </Suspense>
      </PageBody>
    </>
  );
}
