import { Suspense } from "react";
import { connection } from "next/server";
import { getCompaniesForSectorEdit, getKnownSectors, getProfiles } from "@/server/queries";
import { getTaxRates } from "@/server/investments";
import { LoadingBody, PageBody, PageHeader } from "@/components/panel";
import { ProfilesEditor, SectorCorrections } from "./client";
import { TaxForm } from "./taxes";

export const metadata = { title: "Configurações" };

async function Content() {
  await connection();
  const [profiles, sectors, companies, tax] = await Promise.all([getProfiles(), getKnownSectors(), getCompaniesForSectorEdit(), getTaxRates()]);
  return (
    <div className="space-y-8">
      <ProfilesEditor profiles={profiles} knownSectors={sectors} />
      <TaxForm rates={tax.rates} configured={tax.configured} />
      <SectorCorrections companies={companies} knownSectors={sectors} />
    </div>
  );
}

export default function Page() {
  return (
    <>
      <PageHeader title="Configurações" description="Perfis de estratégia, pesos do score, imposto de renda e correções de setor." />
      <PageBody>
        <Suspense fallback={<LoadingBody />}>
          <Content />
        </Suspense>
      </PageBody>
    </>
  );
}
