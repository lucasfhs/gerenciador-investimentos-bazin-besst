"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AXIS, GRID, SERIES, TOOLTIP_STYLE } from "@/lib/chart-colors";
import { fmtBRL } from "@/lib/format";

/** Proventos por ano (ajustados), empilhando extraordinários em outra cor. */
export function AnnualDividendsChart({ data }: { data: { year: number; regular: number; extra: number }[] }) {
  const hasExtra = data.some((d) => d.extra > 0);
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ left: 4, right: 8, top: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} {...GRID} />
        <XAxis dataKey="year" tick={AXIS} stroke="currentColor" strokeOpacity={0.2} tickLine={false} />
        <YAxis tick={AXIS} stroke="currentColor" strokeOpacity={0} width={68} tickFormatter={(v: number) => fmtBRL(v)} />
        <Tooltip
          cursor={{ fill: "currentColor", fillOpacity: 0.05 }}
          contentStyle={TOOLTIP_STYLE}
          formatter={(v, name) => [fmtBRL(Number(v), 4), name === "regular" ? "Recorrente" : "Extraordinário"]}
          labelFormatter={(l) => `Ano ${l} (data-com)`}
        />
        {hasExtra && <Legend formatter={(v) => (v === "regular" ? "Recorrente" : "Extraordinário")} wrapperStyle={{ fontSize: 14 }} iconType="circle" />}
        <Bar dataKey="regular" stackId="a" fill={SERIES[0]} radius={hasExtra ? [0, 0, 0, 0] : [4, 4, 0, 0]} maxBarSize={36} />
        {hasExtra && <Bar dataKey="extra" stackId="a" fill={SERIES[1]} radius={[4, 4, 0, 0]} maxBarSize={36} stroke="var(--card)" strokeWidth={2} />}
      </BarChart>
    </ResponsiveContainer>
  );
}
