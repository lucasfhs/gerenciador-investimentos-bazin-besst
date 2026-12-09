"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Panel, Stat } from "@/components/panel";
import { SignalBadge } from "@/components/signal-badge";
import { parseLocaleNumber } from "@/domain/csv";
import { suggestAporte, type RebalanceCandidate } from "@/domain/rebalance";
import { fmtBRL, fmtPct, fmtQty } from "@/lib/format";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function AporteCalculator({ candidates, monthDividends, hasPositions }: { candidates: RebalanceCandidate[]; monthDividends: number; hasPositions: boolean }) {
  const [cashText, setCashText] = useState("1.000,00");
  const [includeDividends, setIncludeDividends] = useState(true);
  const cash = (parseLocaleNumber(cashText) ?? 0) + (includeDividends ? monthDividends : 0);
  const result = useMemo(() => suggestAporte(cash, candidates), [cash, candidates]);
  const signalBy = new Map(candidates.map((c) => [c.ticker, c.signal]));

  return (
    <div className="space-y-6">
      <Panel>
        <div className="flex flex-wrap items-end gap-6">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="valor-aporte" className="font-normal text-muted-foreground">
              Valor do aporte
            </Label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground">R$</span>
              <Input id="valor-aporte" value={cashText} onChange={(e) => setCashText(e.target.value)} inputMode="decimal" className="h-12 w-56 pl-10 text-xl font-semibold tabular-nums" />
            </div>
          </div>
          <div className="flex items-center gap-3 pb-3">
            <Switch id="somar-proventos" checked={includeDividends} onCheckedChange={setIncludeDividends} />
            <Label htmlFor="somar-proventos" className="font-normal">
              Somar proventos recebidos neste mês ({fmtBRL(monthDividends)})
            </Label>
          </div>
        </div>
        {!hasPositions && (
          <p className="mt-4 text-sm text-muted-foreground">
            Sem posições registradas: todas as ações partem de peso 0%. Registre suas compras em <Link href="/investimentos" className="underline">Meus investimentos</Link> para a sugestão considerar o que você já tem.
          </p>
        )}
      </Panel>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Disponível" value={fmtBRL(result.cash)} />
        <Stat label="Sugerido investir" value={fmtBRL(result.invested)} tone="good" />
        <Stat label="Sobra" value={fmtBRL(result.leftover)} tone="muted" note="não fecha 1 ação sem passar do alvo" />
        <Stat label="Carteira após o aporte" value={fmtBRL(result.totalAfter)} note={`hoje ${fmtBRL(result.totalBefore)}`} />
      </div>

      <Panel
        title="Compras sugeridas"
        description="Só ações abaixo do preço-teto e com peso-alvo. Prioridade = déficit relativo de peso × (1 + margem). Lote fracionário: unidade a unidade."
        flush
      >
        {result.lines.length === 0 ? (
          <p className="px-5 py-4 text-muted-foreground">Nenhuma compra sugerida com esse valor.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5 font-normal text-muted-foreground">Ticker</TableHead>
                <TableHead className="font-normal text-muted-foreground text-right">Quantidade</TableHead>
                <TableHead className="font-normal text-muted-foreground text-right">Cotação</TableHead>
                <TableHead className="font-normal text-muted-foreground text-right">Valor</TableHead>
                <TableHead className="font-normal text-muted-foreground text-right">Margem</TableHead>
                <TableHead className="font-normal text-muted-foreground text-right">Peso antes</TableHead>
                <TableHead className="font-normal text-muted-foreground text-right">Peso depois</TableHead>
                <TableHead className="pr-5 text-right font-normal text-muted-foreground">Alvo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.lines.map((l) => (
                <TableRow key={l.ticker}>
                  <TableCell className="py-3 pl-5">
                    <Link href={`/acao/${l.ticker}`} className="font-mono font-semibold hover:underline">
                      {l.ticker}
                    </Link>
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{fmtQty(l.quantity)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtBRL(l.price)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtBRL(l.amount)}</TableCell>
                  <TableCell className="text-right tabular-nums text-success">{fmtPct(l.margin, true)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtPct(l.weightBefore)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtPct(l.weightAfter)}</TableCell>
                  <TableCell className="pr-5 text-right tabular-nums text-muted-foreground">{fmtPct(l.targetWeight)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>

      {result.excluded.length > 0 && (
        <Panel title="Fora desta sugestão" bodyClassName="flex flex-wrap gap-2">
          {result.excluded.map((e) => (
            <span key={e.ticker} className="inline-flex items-center gap-2 rounded-lg border bg-background px-3 py-1.5 text-sm">
              <span className="font-mono font-semibold">{e.ticker}</span>
              <span className="text-muted-foreground">{e.reason}</span>
              {(e.reason.includes("teto")) && <SignalBadge signal={signalBy.get(e.ticker) ?? null} className="hidden sm:inline-flex" />}
            </span>
          ))}
        </Panel>
      )}
    </div>
  );
}
