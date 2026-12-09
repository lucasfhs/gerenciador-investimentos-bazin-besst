"use client";

import { Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtPct } from "@/lib/format";

import { AXIS, SERIES, TOOLTIP_STYLE } from "@/lib/chart-colors";

const ALVO = SERIES[0];
const ATUAL = SERIES[1];

export interface AllocationDatum {
  sector: string;
  alvo: number;
  atual: number | null;
}

/** Alocação por setor: alvo × atual. "Atual" só aparece quando houver posições registradas (nunca como zero falso). */
export function AllocationChart({ data }: { data: AllocationDatum[] }) {
  const hasCurrent = data.some((d) => d.atual !== null);
  const height = 48 + data.length * (hasCurrent ? 56 : 36);
  return (
    <figure className="rounded-xl border bg-card p-5 shadow-xs">
      <figcaption className="mb-3 text-base font-semibold">
        Alocação por setor: alvo{hasCurrent ? " × atual" : ""}
        {!hasCurrent && (
          <span className="mt-1 block text-sm font-normal text-muted-foreground">
            (o peso atual aparece quando você registrar compras em Meus investimentos)
          </span>
        )}
      </figcaption>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 56, top: 4, bottom: 4 }} barGap={2}>
          <CartesianGrid horizontal={false} stroke="currentColor" strokeOpacity={0.08} />
          <XAxis type="number" domain={[0, "dataMax"]} tickFormatter={(v: number) => fmtPct(v)} tick={AXIS} stroke="currentColor" strokeOpacity={0.2} />
          <YAxis type="category" dataKey="sector" width={110} tick={{ ...AXIS, fontSize: 13 }} stroke="currentColor" strokeOpacity={0.2} />
          <Tooltip
            cursor={{ fill: "currentColor", fillOpacity: 0.05 }}
            formatter={(v, name) => [v === null || v === undefined ? "—" : fmtPct(Number(v)), name === "alvo" ? "Alvo" : "Atual"]}
            contentStyle={TOOLTIP_STYLE}
          />
          {hasCurrent && <Legend formatter={(v) => (v === "alvo" ? "Alvo" : "Atual")} wrapperStyle={{ fontSize: 13 }} />}
          <Bar dataKey="alvo" fill={ALVO} radius={[0, 4, 4, 0]} barSize={hasCurrent ? 16 : 20}>
            <LabelList dataKey="alvo" position="right" formatter={(v) => fmtPct(Number(v))} style={{ fontSize: 13, fill: "currentColor" }} />
          </Bar>
          {hasCurrent && (
            <Bar dataKey="atual" fill={ATUAL} radius={[0, 4, 4, 0]} barSize={16}>
              <LabelList dataKey="atual" position="right" formatter={(v) => (v === null || v === undefined ? "—" : fmtPct(Number(v)))} style={{ fontSize: 13, fill: "currentColor" }} />
            </Bar>
          )}
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}
