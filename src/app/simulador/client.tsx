"use client";

import { useId, useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Panel, Stat } from "@/components/panel";
import { parseLocaleNumber } from "@/domain/csv";
import { simulateSnowball } from "@/domain/snowball";
import { AXIS, GRID, SERIES, TOOLTIP_STYLE } from "@/lib/chart-colors";
import { fmtBRL, fmtVolume } from "@/lib/format";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const n = (s: string) => parseLocaleNumber(s) ?? 0;
const compact = (v: number) => (Math.abs(v) >= 1e3 ? fmtVolume(v) : fmtBRL(v, 0));

function Field({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="font-normal text-muted-foreground">
        {label}
      </Label>
      <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} inputMode="decimal" className="tabular-nums" />
      {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
    </div>
  );
}

function SwitchField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-center gap-3">
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
    </div>
  );
}

export function Simulator({ defaults }: { defaults: { initial: number; dy: number; tax: number; startYear: number } }) {
  const fmt = (v: number, d = 2) => v.toLocaleString("pt-BR", { maximumFractionDigits: d });
  const [initial, setInitial] = useState(fmt(defaults.initial));
  const [monthly, setMonthly] = useState("1.000");
  const [years, setYears] = useState("20");
  const [dy, setDy] = useState(fmt(defaults.dy * 100));
  const [growth, setGrowth] = useState("4");
  const [tax, setTax] = useState(fmt(defaults.tax * 100));
  const [goal, setGoal] = useState("5.000");
  const [reinvest, setReinvest] = useState(true);
  const [growContribution, setGrowContribution] = useState(false);

  const res = useMemo(
    () =>
      simulateSnowball({
        initial: n(initial),
        monthly: n(monthly),
        years: Math.min(60, Math.max(1, Math.round(n(years)))),
        dy: n(dy) / 100,
        dividendGrowth: n(growth) / 100,
        reinvest,
        taxRate: n(tax) / 100,
        growContribution,
        goalMonthlyIncome: n(goal) || null,
      }),
    [initial, monthly, years, dy, growth, tax, goal, reinvest, growContribution],
  );
  const last = res.years.at(-1);
  const rows = res.years.map((y) => ({ ...y, label: String(defaults.startYear + y.year), gain: Math.max(0, y.wealth - y.contributed) }));
  const goalYear = res.goalMonth === null ? null : defaults.startYear + Math.ceil(res.goalMonth / 12);
  const goalValue = n(goal);

  return (
    <div className="space-y-6">
      <Panel>
        <div className="grid grid-cols-2 items-start gap-x-5 gap-y-4 md:grid-cols-4 xl:grid-cols-8">
          <Field label="Patrimônio inicial (R$)" value={initial} onChange={setInitial} hint="padrão: suas posições hoje" />
          <Field label="Aporte mensal (R$)" value={monthly} onChange={setMonthly} />
          <Field label="Horizonte (anos)" value={years} onChange={setYears} />
          <Field label="DY anual (%)" value={dy} onChange={setDy} hint="padrão: yield mínimo do perfil" />
          <Field label="Crescimento dos dividendos (% a.a.)" value={growth} onChange={setGrowth} />
          <Field label="IR sobre proventos (%)" value={tax} onChange={setTax} />
          <Field label="Meta de renda mensal (R$)" value={goal} onChange={setGoal} />
          <div className="flex flex-col gap-3 pt-8">
            <SwitchField label="Reinvestir proventos" checked={reinvest} onChange={setReinvest} />
            <SwitchField label="Corrigir aporte todo ano" checked={growContribution} onChange={setGrowContribution} />
          </div>
        </div>
        <p className="mt-5 text-sm text-muted-foreground">
          Premissas: DY constante sobre o valor de mercado (as cotações sobem junto com os dividendos), renda distribuída mês a mês, valores nominais. É uma
          simulação, não uma previsão.
        </p>
      </Panel>

      {last && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Stat label={`Patrimônio em ${defaults.startYear + last.year}`} value={fmtBRL(last.wealth, 0)} />
          <Stat label="Aportado do bolso" value={fmtBRL(last.contributed, 0)} note={`ganho de ${fmtBRL(last.wealth - last.contributed, 0)}`} />
          <Stat label="Renda mensal no fim" value={fmtBRL(last.monthlyIncome)} note="líquida" />
          <Stat
            label="Meta de renda"
            value={goalValue ? (goalYear ? `em ${goalYear}` : "não atinge") : "—"}
            tone={goalValue ? (goalYear ? "good" : "warn") : "muted"}
            note={goalValue ? (res.goalMonth ? `mês ${res.goalMonth} da simulação` : `${fmtBRL(goalValue)}/mês no horizonte`) : "defina uma meta"}
          />
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Patrimônio" description="Fim de cada ano: aportado do bolso e ganho (valorização + proventos reinvestidos), empilhados.">
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={rows} margin={{ left: 4, right: 8, top: 8, bottom: 0 }}>
              <CartesianGrid vertical={false} {...GRID} />
              <XAxis dataKey="label" tick={AXIS} stroke="currentColor" strokeOpacity={0.2} tickLine={false} minTickGap={16} />
              <YAxis tick={AXIS} stroke="currentColor" strokeOpacity={0} width={96} tickFormatter={compact} />
              <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v, name) => [fmtBRL(Number(v), 0), name === "contributed" ? "Aportado" : "Ganho"]} />
              <Legend formatter={(v) => (v === "contributed" ? "Aportado" : "Ganho")} wrapperStyle={{ fontSize: 14 }} iconType="circle" />
              <Area dataKey="contributed" stackId="w" stroke={SERIES[0]} fill={SERIES[0]} fillOpacity={0.25} strokeWidth={2} />
              <Area dataKey="gain" stackId="w" stroke={SERIES[1]} fill={SERIES[1]} fillOpacity={0.25} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </Panel>
        <Panel title="Renda mensal líquida" description="No último mês de cada ano. A linha tracejada é a meta.">
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={rows} margin={{ left: 4, right: 8, top: 16, bottom: 0 }}>
              <CartesianGrid vertical={false} {...GRID} />
              <XAxis dataKey="label" tick={AXIS} stroke="currentColor" strokeOpacity={0.2} tickLine={false} minTickGap={16} />
              <YAxis tick={AXIS} stroke="currentColor" strokeOpacity={0} width={92} tickFormatter={compact} />
              <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "currentColor", fillOpacity: 0.05 }} formatter={(v) => [fmtBRL(Number(v)), "Renda mensal"]} />
              {goalValue > 0 && (
                <ReferenceLine y={goalValue} stroke="currentColor" strokeDasharray="4 4" strokeOpacity={0.6} label={{ value: `meta ${fmtBRL(goalValue, 0)}`, position: "insideTopLeft", fontSize: 13, fill: "currentColor" }} />
              )}
              <Bar dataKey="monthlyIncome" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={24} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
      </div>

      <Panel title="Ano a ano" flush>
        <div>
          <Table containerClassName="max-h-[28rem] overflow-auto">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5 font-normal text-muted-foreground">Ano</TableHead>
                <TableHead className="font-normal text-muted-foreground text-right">Patrimônio</TableHead>
                <TableHead className="font-normal text-muted-foreground text-right">Aportado</TableHead>
                <TableHead className="font-normal text-muted-foreground text-right">Proventos no ano</TableHead>
                <TableHead className="font-normal text-muted-foreground text-right">Renda mensal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.year} className={goalYear === Number(r.label) ? "bg-success/10 hover:bg-success/15" : undefined}>
                  <TableCell className="pl-5 tabular-nums">{r.label}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtBRL(r.wealth, 0)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtBRL(r.contributed, 0)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtBRL(r.incomeYear, 0)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtBRL(r.monthlyIncome)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Panel>
    </div>
  );
}
