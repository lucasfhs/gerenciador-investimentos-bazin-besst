"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { setExtraordinary, updateItem } from "@/app/actions";
import { DEMO_MODE, DEMO_UNAVAILABLE } from "@/lib/demo";
import { useAction } from "@/components/use-action";
import { ActionMessage } from "@/components/action-message";
import { fmtBRL, fmtDate, fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function ThesisEditor({ ticker, initial }: { ticker: string; initial: string }) {
  const [text, setText] = useState(initial);
  const { pending, msg, run } = useAction();
  return (
    <div className="space-y-2">
      <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} className="max-w-3xl text-base" aria-label={`Tese de ${ticker}`} />
      <div className="flex items-center gap-2">
        <Button disabled={pending || text === initial} onClick={() => run(() => updateItem({ ticker, thesis: text }), "Tese salva")}>
          Salvar tese
        </Button>
        <ActionMessage msg={msg} />
      </div>
    </div>
  );
}

interface Div {
  id: number;
  type: string;
  comDate: string;
  paymentDate: string | null;
  value: number;
  adjustedValue: number;
  extraordinary: boolean;
  extraordinaryManual: boolean | null;
  source: string;
  fetchedAt: string;
}

const TYPE_LABEL: Record<string, string> = {
  DIVIDENDO: "Dividendo",
  JCP: "JCP",
  RENDIMENTO: "Rendimento",
  RESTITUICAO: "Restituição de capital",
  OUTRO: "Provento (sem tipo)",
};

export function DividendsTable({ dividends }: { dividends: Div[] }) {
  const [showAll, setShowAll] = useState(false);
  const { pending, msg, run } = useAction();
  // Últimos 10 anos a partir do provento mais recente (determinístico, sem depender do relógio no render).
  const cutoff = useMemo(() => {
    const latest = dividends[0]?.comDate;
    if (!latest) return "";
    const d = new Date(latest);
    d.setUTCFullYear(d.getUTCFullYear() - 10);
    return d.toISOString();
  }, [dividends]);
  const shown = showAll ? dividends : dividends.filter((d) => d.comDate >= cutoff);
  const byYear = useMemo(() => {
    const m = new Map<number, number>();
    for (const d of dividends) {
      if (d.type === "RESTITUICAO") continue;
      const y = new Date(d.comDate).getUTCFullYear();
      m.set(y, (m.get(y) ?? 0) + d.adjustedValue);
    }
    return [...m].sort((a, b) => b[0] - a[0]).slice(0, 10);
  }, [dividends]);

  if (dividends.length === 0) return <p className="text-sm text-muted-foreground">Nenhum provento registrado.</p>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {byYear.map(([y, v]) => (
          <Badge key={y} variant="outline" className="h-7 gap-1.5 px-2.5 text-sm tabular-nums">
            <span className="text-muted-foreground">{y}</span> {fmtBRL(v, 4)}
          </Badge>
        ))}
        <span className="text-sm text-muted-foreground">total ajustado por ano de data-com</span>
      </div>
      <div className="flex items-center gap-3">
        <Switch id="historico-completo" checked={showAll} onCheckedChange={setShowAll} />
        <Label htmlFor="historico-completo" className="font-normal">
          Mostrar histórico completo ({dividends.length})
        </Label>
        <ActionMessage msg={msg} />
      </div>
      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4 font-normal text-muted-foreground">Data-com</TableHead>
              <TableHead className="font-normal text-muted-foreground">Pagamento</TableHead>
              <TableHead className="font-normal text-muted-foreground">Tipo</TableHead>
              <TableHead className="font-normal text-muted-foreground text-right">Valor (bruto)</TableHead>
              <TableHead className="font-normal text-muted-foreground text-right">Ajustado</TableHead>
              <TableHead className="font-normal text-muted-foreground">Extraordinário?</TableHead>
              <TableHead className="font-normal text-muted-foreground">Fonte</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((d) => (
              <TableRow key={d.id} className={cn(d.extraordinary && "bg-warning/8 hover:bg-warning/12")}>
                <TableCell className="pl-4 tabular-nums">{fmtDate(d.comDate)}</TableCell>
                <TableCell className="tabular-nums">{d.paymentDate ? fmtDate(d.paymentDate) : <span className="text-muted-foreground">— (não informado)</span>}</TableCell>
                <TableCell>{TYPE_LABEL[d.type] ?? d.type}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtBRL(d.value, 4)}</TableCell>
                <TableCell className="text-right tabular-nums">{d.type === "RESTITUICAO" ? "não conta" : fmtBRL(d.adjustedValue, 4)}</TableCell>
                <TableCell>
                  {d.type === "RESTITUICAO" ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <Select
                      disabled={pending || DEMO_MODE}
                      value={d.extraordinaryManual === null ? "auto" : d.extraordinaryManual ? "sim" : "nao"}
                      onValueChange={(val) => {
                        const v = val === "auto" ? null : val === "sim";
                        run(() => setExtraordinary(d.id, v), "Decisão salva e indicadores recalculados");
                      }}
                      items={[
                        { value: "auto", label: d.extraordinaryManual === null ? `Automático (${d.extraordinary ? "sim" : "não"})` : "Automático" },
                        { value: "sim", label: "Sim (excluir)" },
                        { value: "nao", label: "Não (normal)" },
                      ]}
                    >
                      <SelectTrigger size="sm" className="w-48" aria-label={`Extraordinário: provento de ${fmtDate(d.comDate)}`} title={DEMO_MODE ? DEMO_UNAVAILABLE : undefined}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto">{d.extraordinaryManual === null ? `Automático (${d.extraordinary ? "sim" : "não"})` : "Automático"}</SelectItem>
                        <SelectItem value="sim">Sim (excluir)</SelectItem>
                        <SelectItem value="nao">Não (normal)</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground" title={`baixado em ${fmtDateTime(d.fetchedAt)}`}>
                  {d.source}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
