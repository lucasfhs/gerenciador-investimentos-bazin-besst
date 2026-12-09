"use client";

import { Fragment } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ScoreComponent } from "@/domain/score";
import { DASH, fmtNum } from "@/lib/format";
import { cn } from "@/lib/utils";
import { scoreTone } from "@/lib/score-tone";

/** Barra do quanto cada componente contribuiu (largura = nota 0–100). */
export function ScoreBreakdown({ components }: { components: ScoreComponent[] }) {
  return (
    <div className="grid w-full grid-cols-[auto_minmax(4rem,1fr)_auto] items-center gap-x-3 gap-y-2 text-sm">
      {components.map((c) => (
        <Fragment key={c.key}>
          <span className="whitespace-nowrap">
            {c.label} <span className="opacity-60">({c.weight})</span>
          </span>
          <span className="h-1.5 overflow-hidden rounded-full bg-current/15">
            {c.points !== null && <span className="block h-full rounded-full bg-current" style={{ width: `${c.points}%` }} />}
          </span>
          <span className="text-right whitespace-nowrap tabular-nums">{c.points === null ? "s/ dado" : `+${fmtNum(c.contribution, 1)}`}</span>
        </Fragment>
      ))}
    </div>
  );
}

export function ScoreBadge({ score, components, className }: { score: number | null; components: ScoreComponent[]; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<span />}
        className={cn("inline-flex h-7 min-w-10 cursor-help items-center justify-center rounded-md border px-2 text-sm font-semibold tabular-nums", scoreTone(score), className)}
      >
        {score === null ? DASH : fmtNum(score)}
      </TooltipTrigger>
      <TooltipContent className="w-[25rem] max-w-[calc(100vw-1.5rem)] flex-col items-stretch gap-2.5 p-3 text-left">
        <span className="font-medium">{score === null ? "Score indisponível: menos da metade dos pesos tem dado" : `Score ${fmtNum(score)} de 100`}</span>
        <ScoreBreakdown components={components} />
        <span className="opacity-70">Componentes sem dado saem da conta e o peso é redistribuído. Pesos em Configurações.</span>
      </TooltipContent>
    </Tooltip>
  );
}
