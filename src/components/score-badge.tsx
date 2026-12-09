"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ScoreComponent } from "@/domain/score";
import { DASH, fmtNum } from "@/lib/format";
import { cn } from "@/lib/utils";
import { scoreTone } from "@/lib/score-tone";

/** Barra do quanto cada componente contribuiu (largura = nota 0–100). */
export function ScoreBreakdown({ components }: { components: ScoreComponent[] }) {
  return (
    <div className="flex w-80 flex-col gap-2 text-sm">
      {components.map((c) => (
        <div key={c.key} className="grid grid-cols-[10rem_1fr_3rem] items-center gap-2">
          <span className="truncate">
            {c.label} <span className="opacity-60">({c.weight})</span>
          </span>
          <span className="h-1.5 overflow-hidden rounded-full bg-current/15">
            {c.points !== null && <span className="block h-full rounded-full bg-current" style={{ width: `${c.points}%` }} />}
          </span>
          <span className="text-right tabular-nums">{c.points === null ? "s/ dado" : `+${fmtNum(c.contribution, 1)}`}</span>
        </div>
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
      <TooltipContent className="flex-col items-start gap-2 text-left">
        <span className="font-medium">{score === null ? "Score indisponível: menos da metade dos pesos tem dado" : `Score ${fmtNum(score)} de 100`}</span>
        <ScoreBreakdown components={components} />
        <span className="opacity-70">Componentes sem dado saem da conta e o peso é redistribuído. Pesos em Configurações.</span>
      </TooltipContent>
    </Tooltip>
  );
}
