import { connection } from "next/server";
import { getDataStatus } from "@/server/queries";
import { DEMO_MODE } from "@/lib/demo";
import { fmtDate } from "@/lib/format";
import { ResetDemoButton } from "./demo-reset";

/** Faixa da versão demo: de quando são os dados e onde ficam as alterações do visitante. */
export async function DemoBanner() {
  if (!DEMO_MODE) return null;
  await connection();
  const { lastQuoteDate } = await getDataStatus();
  return (
    <div className="border-b bg-link/8">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 text-sm sm:px-6">
        <span>
          <span className="font-semibold">Versão demo</span>
          {lastQuoteDate && <> · dados de mercado até {fmtDate(lastQuoteDate)}</>} · suas alterações ficam só neste navegador
        </span>
        <ResetDemoButton />
      </div>
    </div>
  );
}
