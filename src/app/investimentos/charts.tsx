"use client";

import { Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AXIS, GRID, SERIES, TOOLTIP_STYLE } from "@/lib/chart-colors";
import { fmtBRL, fmtMonth } from "@/lib/format";
import type { MonthIncome } from "@/domain/positions";

const LABEL: Record<string, string> = { received: "Recebido", declared: "Declarado", estimated: "Estimado" };

/** Renda mensal líquida: recebida (passado) e projetada (declarada + estimada). */
export function IncomeChart({ data, currentMonth }: { data: MonthIncome[]; currentMonth: string }) {
  const rows = data.map((d) => ({ ...d, label: fmtMonth(d.month) }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={rows} margin={{ left: 4, right: 8, top: 16, bottom: 0 }}>
        <CartesianGrid vertical={false} {...GRID} />
        <XAxis dataKey="label" tick={AXIS} stroke="currentColor" strokeOpacity={0.2} tickLine={false} interval={1} />
        <YAxis tick={AXIS} stroke="currentColor" strokeOpacity={0} width={76} tickFormatter={(v: number) => fmtBRL(v, 0)} />
        <Tooltip
          cursor={{ fill: "currentColor", fillOpacity: 0.05 }}
          contentStyle={TOOLTIP_STYLE}
          formatter={(v, name) => [fmtBRL(Number(v)), LABEL[String(name)]]}
        />
        <Legend formatter={(v) => LABEL[String(v)]} wrapperStyle={{ fontSize: 14 }} iconType="circle" />
        <ReferenceLine x={fmtMonth(currentMonth)} stroke="currentColor" strokeOpacity={0.35} strokeDasharray="3 3" label={{ value: "hoje", position: "top", fontSize: 13, fill: "currentColor" }} />
        <Bar dataKey="received" stackId="a" fill={SERIES[0]} maxBarSize={28} />
        <Bar dataKey="declared" stackId="a" fill={SERIES[1]} maxBarSize={28} stroke="var(--card)" strokeWidth={1} />
        <Bar dataKey="estimated" stackId="a" fill={SERIES[2]} radius={[4, 4, 0, 0]} maxBarSize={28} stroke="var(--card)" strokeWidth={1} />
      </BarChart>
    </ResponsiveContainer>
  );
}
