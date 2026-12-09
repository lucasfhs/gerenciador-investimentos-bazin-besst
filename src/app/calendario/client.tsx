"use client";

import Link from "next/link";
import { useState } from "react";
import { fmtBRL, fmtDate, fmtQty } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export interface CalendarEvent {
  key: string;
  date: string; // ISO
  kind: "COM" | "PAGAMENTO";
  ticker: string;
  company: string;
  list: "CARTEIRA" | "RADAR";
  type: string;
  value: number;
  quantity: number;
  /** Data-com do mesmo provento (para eventos de pagamento) ou pagamento (para data-com). */
  other: string | null;
}

const TYPE: Record<string, string> = { DIVIDENDO: "Dividendo", JCP: "JCP", RENDIMENTO: "Rendimento", RESTITUICAO: "Restituição de capital", OUTRO: "Outro" };
const MONTH = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
const WEEKDAY = new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" });

export function Calendar({ events, today }: { events: CalendarEvent[]; today: string }) {
  const [list, setList] = useState<"TODAS" | "CARTEIRA" | "RADAR">("TODAS");
  const [kind, setKind] = useState<"TODOS" | "COM" | "PAGAMENTO">("TODOS");
  const shown = events.filter((e) => (list === "TODAS" || e.list === list) && (kind === "TODOS" || e.kind === kind));
  const months = new Map<string, CalendarEvent[]>();
  for (const e of shown) {
    const m = e.date.slice(0, 7);
    months.set(m, [...(months.get(m) ?? []), e]);
  }
  const seg = <T extends string>(value: T, set: (v: T) => void, opts: [T, string][], label: string) => (
    <ToggleGroup variant="outline" value={[value]} onValueChange={(v: string[]) => v[0] && set(v[0] as T)} aria-label={label}>
      {opts.map(([v, l]) => (
        <ToggleGroupItem key={v} value={v} className="px-3.5">
          {l}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        {seg(list, setList, [
          ["TODAS", "Carteira e radar"],
          ["CARTEIRA", "Carteira"],
          ["RADAR", "Radar"],
        ], "Lista")}
        {seg(kind, setKind, [
          ["TODOS", "Data-com e pagamento"],
          ["COM", "Só data-com"],
          ["PAGAMENTO", "Só pagamento"],
        ], "Tipo de data")}
      </div>
      {months.size === 0 && <p className="text-muted-foreground">Nenhum provento anunciado no período.</p>}
      {[...months.entries()].map(([m, evs]) => (
        <section key={m}>
          <h2 className="mb-3 text-lg font-semibold tracking-tight first-letter:uppercase">{MONTH.format(new Date(`${m}-01T00:00:00Z`))}</h2>
          <ol className="divide-y rounded-xl border bg-card shadow-xs">
            {evs.map((e) => {
              const past = e.date < today;
              const isToday = e.date.slice(0, 10) === today.slice(0, 10);
              return (
                <li key={e.key} className={cn("grid grid-cols-[4.5rem_7.5rem_1fr_auto] items-center gap-4 px-5 py-3", past && "opacity-55", isToday && "bg-link/6")}>
                  <div className="leading-tight">
                    <div className="font-semibold tabular-nums">{fmtDate(e.date).slice(0, 5)}</div>
                    <div className="text-sm text-muted-foreground">{isToday ? "hoje" : WEEKDAY.format(new Date(e.date))}</div>
                  </div>
                  <Badge variant={e.kind === "COM" ? "warning" : "success"} className="w-fit">
                    {e.kind === "COM" ? "Data-com" : "Pagamento"}
                  </Badge>
                  <div className="min-w-0">
                    <Link href={`/acao/${e.ticker}`} className="font-mono font-semibold hover:underline">
                      {e.ticker}
                    </Link>
                    <Badge variant="muted" className="ml-2 h-5 px-2 text-xs">
                      {e.list === "CARTEIRA" ? "carteira" : "radar"}
                    </Badge>
                    <div className="truncate text-sm text-muted-foreground">
                      {TYPE[e.type] ?? e.type} de {fmtBRL(e.value, 4)} por ação
                      {e.other && (e.kind === "COM" ? ` · paga em ${fmtDate(e.other)}` : ` · data-com ${fmtDate(e.other)}`)}
                      {e.kind === "COM" && !e.other && " · pagamento a definir"}
                    </div>
                  </div>
                  <div className="text-right text-sm tabular-nums">
                    {e.quantity > 0 ? (
                      <>
                        <div className="text-base font-semibold">{fmtBRL(e.quantity * e.value)}</div>
                        <div className="text-muted-foreground">{fmtQty(e.quantity)} ações (bruto)</div>
                      </>
                    ) : (
                      <span className="text-muted-foreground">sem posição</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
