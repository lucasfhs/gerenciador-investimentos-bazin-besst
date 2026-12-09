import { Suspense } from "react";
import { connection } from "next/server";
import { getActiveProfile, getOpportunities } from "@/server/queries";
import { fmtPct } from "@/lib/format";
import { LoadingBody, PageBody, PageHeader } from "@/components/panel";
import { OpportunitiesTable } from "./table";

export const metadata = { title: "Oportunidades" };

async function Content() {
  await connection();
  const profile = await getActiveProfile();
  if (!profile) return <p>Nenhum perfil de estratégia. Rode <code>npm run setup</code>.</p>;
  const rows = await getOpportunities(profile);
  if (rows.length === 0) return <p>Sem dados ainda. Rode <code>npm run ingest -- full</code>.</p>;
  return (
    <>
      <p className="max-w-5xl text-muted-foreground">
        Perfil <span className="font-medium text-foreground">{profile.name}</span>: preço-teto = provento médio dos últimos {profile.years} anos ÷ yield mínimo de{" "}
        {fmtPct(profile.minYield)}
        {profile.excludeExtraordinary ? ", sem proventos extraordinários" : ", incluindo extraordinários"}. &quot;Perto do teto&quot; = até{" "}
        {fmtPct(profile.nearThreshold)} acima. Setores perenes (BESST): {profile.perennialSectors.join(", ")}.
      </p>
      <OpportunitiesTable rows={rows} years={profile.years} />
    </>
  );
}

export default function Page() {
  return (
    <>
      <PageHeader title="Oportunidades" description="Todas as ações da B3 com proventos, preço-teto, fundamentos e score." wide />
      <PageBody className="space-y-4" wide>
        <Suspense fallback={<LoadingBody cards={0} />}>
          <Content />
        </Suspense>
      </PageBody>
    </>
  );
}
