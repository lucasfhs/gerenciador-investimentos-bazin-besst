"use client";

import { AlertTriangle } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DASH, fmtDate, fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface Source {
  source: string;
  at: string;
  /** "date" = data de calendário (pregão); "instant" = horário da coleta. */
  kind?: "date" | "instant";
}

/**
 * Número com procedência: tooltip com fonte e data da última atualização.
 * Valor ausente aparece como "—" com aviso, nunca como zero.
 */
export function Num({
  text,
  missing,
  sources,
  note,
  className,
  missingReason = "Dado indisponível",
}: {
  text: string;
  missing?: boolean;
  sources: (Source | undefined)[];
  note?: string;
  className?: string;
  missingReason?: string;
}) {
  const isMissing = missing ?? text === DASH;
  const srcs = sources.filter((s): s is Source => !!s);
  return (
    <Tooltip>
      <TooltipTrigger
        render={<span />}
        className={cn("cursor-help tabular-nums underline decoration-dotted decoration-muted-foreground/40 underline-offset-4", className)}
      >
        {isMissing ? (
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            {DASH}
            <AlertTriangle className="size-3 text-amber-500" aria-label={missingReason} />
          </span>
        ) : (
          text
        )}
      </TooltipTrigger>
      <TooltipContent className="flex-col items-start gap-0.5 text-left">
        {isMissing && <span className="font-medium">{missingReason}</span>}
        {note && <span>{note}</span>}
        {srcs.length === 0 && <span>Sem fonte registrada</span>}
        {srcs.map((s, i) => (
          <span key={i}>
            Fonte: {s.source} · {s.kind === "instant" ? `atualizado em ${fmtDateTime(s.at)}` : `pregão de ${fmtDate(s.at)}`}
          </span>
        ))}
      </TooltipContent>
    </Tooltip>
  );
}
