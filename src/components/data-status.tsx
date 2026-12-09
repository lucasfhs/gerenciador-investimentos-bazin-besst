import { connection } from "next/server";
import { getActiveProfile, getDataStatus } from "@/server/queries";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** Data da última atualização dos dados (exibida em todas as telas). */
export async function DataStatusBar() {
  await connection();
  const s = await getDataStatus();
  if (!s.lastQuoteDate) return <span className="text-sm text-warning">Sem dados: rode npm run ingest -- full</span>;
  return (
    <Tooltip>
      <TooltipTrigger render={<span />} className="inline-flex cursor-help items-center gap-2 text-sm text-muted-foreground">
        <span className="relative flex size-2">
          <span className={s.lastCompaniesStatus === "partial" ? "size-2 rounded-full bg-warning" : "size-2 rounded-full bg-success"} />
        </span>
        <span className="hidden sm:inline">Dados até</span>
        <span className="font-medium text-foreground">{fmtDate(s.lastQuoteDate)}</span>
      </TooltipTrigger>
      <TooltipContent className="flex-col items-start gap-0.5 text-left">
        <span>Cotações (B3 COTAHIST): pregão de {fmtDate(s.lastQuoteDate)}, baixadas em {fmtDateTime(s.lastQuotesRun)}</span>
        <span>
          Proventos e setores (B3): {fmtDateTime(s.lastCompaniesRun)}
          {s.lastCompaniesStatus === "partial" && " (alguns emissores com falha: veja o log da ingestão)"}
        </span>
        <span>Demonstrações (CVM): {fmtDateTime(s.lastFinancialsRun)}</span>
      </TooltipContent>
    </Tooltip>
  );
}

/** Nome do perfil ativo, ao lado da marca (como o "projeto" no topo). */
export async function ActiveProfileName() {
  await connection();
  const p = await getActiveProfile();
  return <span className="truncate">{p?.name ?? "sem perfil"}</span>;
}
