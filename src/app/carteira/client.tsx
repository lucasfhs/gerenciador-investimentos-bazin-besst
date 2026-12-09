"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, ArrowRightLeft, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ActionMessage } from "@/components/action-message";
import { useAction } from "@/components/use-action";
import { Warnings } from "@/components/panel";
import { SignalBadge } from "@/components/signal-badge";
import { addToList, deleteSectorTarget, removeFromLists, updateItem, upsertSectorTarget } from "@/app/actions";
import { DASH, fmtBRL, fmtPct } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PortfolioRow } from "@/server/queries";
import { AllocationChart } from "./chart";

type Target = { sector: string; weight: number; splitMode: "EQUAL" | "MANUAL" };

const pctInput = (v: number | null) => (v === null ? "" : (v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 }));
const SPLIT = [
  { value: "EQUAL", label: "Igual entre as ações" },
  { value: "MANUAL", label: "Manual por ação" },
];

function SectorHeader({ target, count, sector }: { target: Target | undefined; count: number; sector: string }) {
  const [weight, setWeight] = useState(pctInput(target?.weight ?? null));
  const [mode, setMode] = useState<"EQUAL" | "MANUAL">(target?.splitMode ?? "EQUAL");
  const { pending, msg, run } = useAction();
  const dirty = weight !== pctInput(target?.weight ?? null) || mode !== (target?.splitMode ?? "EQUAL");
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b px-5 py-4">
      <div className="mr-auto flex items-baseline gap-2">
        <h3 className="text-lg font-semibold tracking-tight">{sector}</h3>
        <span className="text-sm text-muted-foreground">{count} ação(ões)</span>
        {!target && <Badge variant="warning">sem peso-alvo</Badge>}
      </div>
      <div className="flex items-center gap-2">
        <Label htmlFor={`peso-${sector}`} className="font-normal text-muted-foreground">
          Peso-alvo
        </Label>
        <div className="relative">
          <Input id={`peso-${sector}`} value={weight} onChange={(e) => setWeight(e.target.value)} inputMode="decimal" className="w-24 pr-7 text-right tabular-nums" />
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">%</span>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Label className="font-normal text-muted-foreground">Divisão</Label>
        <Select value={mode} onValueChange={(v) => setMode(v as "EQUAL" | "MANUAL")} items={SPLIT}>
          <SelectTrigger className="w-52" aria-label={`Divisão do peso de ${sector}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SPLIT.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button disabled={pending || !dirty || weight.trim() === ""} onClick={() => run(() => upsertSectorTarget({ sector, weight, splitMode: mode }), "Salvo")}>
        Salvar
      </Button>
      <ActionMessage msg={msg} />
    </div>
  );
}

function ManualWeight({ row }: { row: PortfolioRow }) {
  const [v, setV] = useState(pctInput(row.manualWeight));
  const { pending, msg, run } = useAction();
  return (
    <span className="inline-flex items-center justify-end gap-1">
      <span className="relative">
        <Input
          value={v}
          onChange={(e) => setV(e.target.value)}
          onBlur={() => v !== pctInput(row.manualWeight) && run(() => updateItem({ ticker: row.ticker, manualWeight: v }))}
          placeholder="auto"
          inputMode="decimal"
          disabled={pending}
          className="h-8 w-20 pr-6 text-right tabular-nums"
          aria-label={`Peso de ${row.ticker} dentro do setor, em %`}
        />
        <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
      </span>
      {msg && !msg.ok && <span className="text-sm text-destructive">{msg.text}</span>}
    </span>
  );
}

/** Ações da linha num menu "…" (padrão Vercel). */
function RowActions({ row, sectors }: { row: PortfolioRow; sectors: string[] }) {
  const { pending, msg, run } = useAction();
  return (
    <span className="inline-flex items-center gap-2">
      {msg && !msg.ok && <span className="text-sm text-destructive">{msg.text}</span>}
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" disabled={pending} aria-label={`Ações para ${row.ticker}`} />}>
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuGroup>
            <DropdownMenuLabel>{row.ticker}</DropdownMenuLabel>
            {row.list === "CARTEIRA" ? (
              <>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>Mudar de setor</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup value={row.sector} onValueChange={(v) => run(() => updateItem({ ticker: row.ticker, sector: String(v) }))}>
                      {[...new Set([row.sector, ...sectors])].map((s) => (
                        <DropdownMenuRadioItem key={s} value={s}>
                          {s}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuItem onClick={() => run(() => addToList(row.ticker, "RADAR"))}>
                  <ArrowRightLeft /> Mover para o radar
                </DropdownMenuItem>
              </>
            ) : (
              <DropdownMenuItem onClick={() => run(() => addToList(row.ticker, "CARTEIRA"))}>
                <Plus /> Adicionar à carteira
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => run(() => removeFromLists(row.ticker))}>
            <Trash2 /> Remover {row.list === "CARTEIRA" ? "da carteira" : "do radar"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}

function ItemsTable({ rows, manual, sectors, showSector = false }: { rows: PortfolioRow[]; manual: boolean; sectors: string[]; showSector?: boolean }) {
  const head = "font-normal text-muted-foreground";
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className={cn("pl-5", head)}>Ação</TableHead>
          {showSector && <TableHead className={head}>Setor</TableHead>}
          {!showSector && <TableHead className={cn("text-right", head)}>Peso-alvo</TableHead>}
          {!showSector && manual && <TableHead className={cn("text-right", head)}>Peso no setor</TableHead>}
          {!showSector && <TableHead className={cn("text-right", head)}>Peso atual</TableHead>}
          <TableHead className={cn("text-right", head)}>Cotação</TableHead>
          <TableHead className={cn("text-right", head)}>Preço-teto</TableHead>
          <TableHead className={cn("text-right", head)}>Margem</TableHead>
          <TableHead className={head}>Sinal</TableHead>
          <TableHead className={head}>Tese</TableHead>
          <TableHead className="w-12 pr-5" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => {
          const s = r.snapshot;
          return (
            <TableRow key={r.ticker}>
              <TableCell className="py-3 pl-5">
                <div className="flex items-center gap-1.5">
                  <Link href={`/acao/${r.ticker}`} className="font-mono font-semibold hover:underline">
                    {r.ticker}
                  </Link>
                  {!r.active && (
                    <span title="Sem negociação recente: o ticker pode ter mudado" className="text-destructive">
                      <AlertTriangle className="size-4" />
                    </span>
                  )}
                </div>
                <div className="max-w-56 truncate text-sm text-muted-foreground" title={r.company}>
                  {r.company}
                </div>
              </TableCell>
              {showSector && <TableCell>{r.sector}</TableCell>}
              {!showSector && <TableCell className="text-right tabular-nums">{fmtPct(r.targetWeight)}</TableCell>}
              {!showSector && manual && (
                <TableCell className="text-right">
                  <ManualWeight row={r} />
                </TableCell>
              )}
              {!showSector && (
                <TableCell
                  className={cn(
                    "text-right tabular-nums",
                    r.currentWeight === null && "text-muted-foreground",
                    r.currentWeight !== null && r.targetWeight !== null && r.currentWeight < r.targetWeight - 0.01 && "text-amber-700 dark:text-warning",
                  )}
                  title={r.currentWeight === null ? "Registre compras em Meus investimentos" : "Valor de mercado da posição ÷ valor das posições da carteira"}
                >
                  {fmtPct(r.currentWeight)}
                </TableCell>
              )}
              <TableCell className="text-right tabular-nums">{fmtBRL(s?.price)}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtBRL(s?.ceilingPrice)}</TableCell>
              <TableCell className={cn("text-right font-medium tabular-nums", s?.margin != null && (s.margin >= 0 ? "text-success" : "text-destructive"))}>
                {fmtPct(s?.margin, true)}
              </TableCell>
              <TableCell>
                <SignalBadge signal={s?.signal ?? null} />
              </TableCell>
              <TableCell className="max-w-80 truncate text-sm text-muted-foreground" title={r.thesis}>
                {r.thesis || DASH}
              </TableCell>
              <TableCell className="pr-5 text-right">
                <RowActions row={r} sectors={sectors} />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function NewSector({ knownSectors, used }: { knownSectors: string[]; used: string[] }) {
  const [sector, setSector] = useState("");
  const [weight, setWeight] = useState("");
  const { pending, msg, run } = useAction();
  return (
    <Card className="flex-row flex-wrap items-end gap-4 border border-dashed px-5 py-5 shadow-none ring-0">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="novo-setor" className="font-normal text-muted-foreground">
          Novo setor na carteira
        </Label>
        <Input id="novo-setor" list="known-sectors" value={sector} onChange={(e) => setSector(e.target.value)} className="w-56" placeholder="ex.: Gás" />
        <datalist id="known-sectors">
          {knownSectors
            .filter((s) => !used.includes(s))
            .map((s) => (
              <option key={s} value={s} />
            ))}
        </datalist>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="novo-peso" className="font-normal text-muted-foreground">
          Peso-alvo (%)
        </Label>
        <Input id="novo-peso" value={weight} onChange={(e) => setWeight(e.target.value)} inputMode="decimal" className="w-28" />
      </div>
      <Button
        variant="outline"
        disabled={pending || !sector.trim() || !weight.trim()}
        onClick={() =>
          run(async () => {
            const r = await upsertSectorTarget({ sector, weight, splitMode: "EQUAL" });
            if (r.ok) {
              setSector("");
              setWeight("");
            }
            return r;
          }, "Setor adicionado")
        }
      >
        <Plus /> Adicionar setor
      </Button>
      <ActionMessage msg={msg} />
    </Card>
  );
}

function DeleteSector({ sector }: { sector: string }) {
  const { pending, msg, run } = useAction();
  return (
    <span className="inline-flex items-center gap-2">
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => deleteSectorTarget(sector))}>
        <Trash2 /> Excluir setor
      </Button>
      <ActionMessage msg={msg} />
    </span>
  );
}

export function PortfolioView({
  rows,
  targets,
  warnings,
  profileName,
  knownSectors,
}: {
  rows: PortfolioRow[];
  targets: Target[];
  warnings: string[];
  profileName: string;
  knownSectors: string[];
}) {
  const carteira = rows.filter((r) => r.list === "CARTEIRA");
  const radar = rows.filter((r) => r.list === "RADAR");
  const targetBy = new Map(targets.map((t) => [t.sector, t]));
  // Ordem: setores com alvo (maior peso primeiro), depois setores da carteira sem alvo.
  const sectorOrder = [...targets.map((t) => t.sector), ...[...new Set(carteira.map((r) => r.sector))].filter((s) => !targetBy.has(s))];
  const totalTarget = targets.reduce((a, t) => a + t.weight, 0);
  const below = carteira.filter((r) => r.snapshot?.signal === "ABAIXO").length;
  const chartData = targets.map((t) => {
    const current = carteira.filter((r) => r.sector === t.sector).map((r) => r.currentWeight);
    return { sector: t.sector, alvo: t.weight, atual: current.some((c) => c !== null) ? current.reduce<number>((a, c) => a + (c ?? 0), 0) : null };
  });
  const sectorChoices = targets.map((t) => t.sector);
  const card = "gap-0 overflow-hidden border py-0 shadow-xs ring-0";

  return (
    <div className="space-y-6">
      <p className="text-muted-foreground">
        <span className="font-medium text-foreground">{carteira.length}</span> ações em {sectorOrder.length} setores ·{" "}
        <span className="font-medium text-success">{below}</span> abaixo do teto (perfil {profileName}) · soma dos pesos-alvo:{" "}
        <span className={cn("font-medium text-foreground", Math.abs(totalTarget - 1) > 1e-6 && "text-amber-700 dark:text-warning")}>{fmtPct(totalTarget)}</span>
      </p>

      <Warnings items={warnings} />

      <AllocationChart data={chartData} />

      {sectorOrder.map((sector) => {
        const items = carteira.filter((r) => r.sector === sector);
        const t = targetBy.get(sector);
        return (
          <Card key={sector} className={card}>
            <SectorHeader key={`${sector}-${t?.weight}-${t?.splitMode}`} sector={sector} target={t} count={items.length} />
            {items.length ? (
              <ItemsTable rows={items} manual={t?.splitMode === "MANUAL"} sectors={sectorChoices} />
            ) : (
              <div className="flex flex-wrap items-center gap-3 px-5 py-4 text-muted-foreground">
                Nenhuma ação neste setor. Adicione pela tela de Oportunidades.
                <DeleteSector sector={sector} />
              </div>
            )}
          </Card>
        );
      })}

      <NewSector knownSectors={knownSectors} used={sectorOrder} />

      <Card className={card}>
        <div className="border-b px-5 py-4">
          <h3 className="text-lg font-semibold tracking-tight">Radar</h3>
          <p className="text-sm text-muted-foreground">Ações acompanhadas fora da carteira perene.</p>
        </div>
        {radar.length ? <ItemsTable rows={radar} manual={false} sectors={sectorChoices} showSector /> : <p className="px-5 py-4 text-muted-foreground">Radar vazio.</p>}
      </Card>
    </div>
  );
}
