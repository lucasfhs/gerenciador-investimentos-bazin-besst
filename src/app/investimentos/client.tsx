"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { FileUp, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { DEMO_EXAMPLE_NOTE } from "@/lib/demo";
import { ActionMessage } from "@/components/action-message";
import { useAction } from "@/components/use-action";
import { addTransaction, deleteTransaction, importTransactions } from "@/app/actions";
import { parseTradesCsv } from "@/domain/csv";
import { fmtBRL, fmtDate, fmtQty } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TransactionRow } from "@/server/investments";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const todayBr = (iso: string) => fmtDate(iso);

function Field({ label, htmlFor, children, className }: { label: string; htmlFor?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={htmlFor} className="font-normal text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

export function TradeForm({ today, tickers }: { today: string; tickers: string[] }) {
  const [date, setDate] = useState(todayBr(today));
  const [ticker, setTicker] = useState("");
  const [side, setSide] = useState<"COMPRA" | "VENDA">("COMPRA");
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [fees, setFees] = useState("0");
  const [note, setNote] = useState("");
  const { pending, msg, run } = useAction();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await addTransaction({ date, ticker, side, quantity, price, fees, note });
          if (r.ok) {
            setQuantity("");
            setPrice("");
            setFees("0");
            setNote("");
          }
          return r;
        });
      }}
    >
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Field label="Data (dd/mm/aaaa)" htmlFor="op-data">
          <Input id="op-data" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Field label="Ticker" htmlFor="op-ticker">
          <Input id="op-ticker" value={ticker} onChange={(e) => setTicker(e.target.value.toUpperCase())} list="tickers-carteira" placeholder="TAEE11" required className="font-mono" />
          <datalist id="tickers-carteira">
            {tickers.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </Field>
        <Field label="Operação">
          <ToggleGroup
            variant="outline"
            value={[side]}
            onValueChange={(v: string[]) => v[0] && setSide(v[0] as "COMPRA" | "VENDA")}
            className="w-full"
            aria-label="Compra ou venda"
          >
            <ToggleGroupItem value="COMPRA" className="flex-1">
              Compra
            </ToggleGroupItem>
            <ToggleGroupItem value="VENDA" className="flex-1">
              Venda
            </ToggleGroupItem>
          </ToggleGroup>
        </Field>
        <Field label="Quantidade" htmlFor="op-qtd">
          <Input id="op-qtd" value={quantity} onChange={(e) => setQuantity(e.target.value)} inputMode="decimal" required />
        </Field>
        <Field label="Preço (R$)" htmlFor="op-preco">
          <Input id="op-preco" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="35,20" required />
        </Field>
        <Field label="Taxas (R$)" htmlFor="op-taxas">
          <Input id="op-taxas" value={fees} onChange={(e) => setFees(e.target.value)} inputMode="decimal" />
        </Field>
        <Field label="Nota (opcional)" htmlFor="op-nota" className="col-span-2 sm:col-span-3">
          <Input id="op-nota" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
        </Field>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando…" : "Registrar operação"}
        </Button>
        <ActionMessage msg={msg} />
      </div>
    </form>
  );
}

const EXAMPLE = "data;ticker;operacao;quantidade;preco;taxas;nota\n15/03/2024;TAEE11;compra;100;35,20;4,90;corretora X\n02/04/2024;BBSE3;compra;50;33,10;0;";

export function CsvImport({ today }: { today: string }) {
  const [text, setText] = useState("");
  const { pending, msg, run } = useAction();
  const preview = useMemo(() => (text.trim() ? parseTradesCsv(text, today.slice(0, 10)) : null), [text, today]);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Cabeçalho obrigatório com <code>data;ticker;quantidade;preco</code> e, opcionalmente, <code>operacao</code> (compra/venda), <code>taxas</code> e{" "}
        <code>nota</code>. Separador <code>;</code> ou <code>,</code>; números como <code>1.234,56</code> ou <code>1234.56</code>; datas dd/mm/aaaa ou aaaa-mm-dd.
        A importação é tudo ou nada.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label className={cn(buttonVariants({ variant: "outline" }), "cursor-pointer")}>
          <FileUp />
          Escolher arquivo .csv
          <input
            type="file"
            accept=".csv,text/csv,text/plain"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setText(await f.text());
            }}
          />
        </label>
        <Button variant="ghost" onClick={() => setText(EXAMPLE)}>
          Colar exemplo
        </Button>
      </div>
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        placeholder="…ou cole o conteúdo aqui"
        className="font-mono text-sm"
        spellCheck={false}
        aria-label="Conteúdo do CSV"
      />
      {preview && (
        <div className="space-y-2">
          <p className="text-sm">
            <strong>{preview.trades.length}</strong> operação(ões) válida(s)
            {preview.errors.length > 0 && (
              <>
                {" "}
                · <strong className="text-destructive">{preview.errors.length} com erro</strong>
              </>
            )}
          </p>
          {preview.errors.length > 0 && (
            <ul className="max-h-40 space-y-0.5 overflow-auto rounded-lg border border-destructive/30 bg-destructive/8 p-3 text-sm text-destructive">
              {preview.errors.map((e) => (
                <li key={e.line}>
                  Linha {e.line}: {e.message}
                </li>
              ))}
            </ul>
          )}
          {preview.trades.length > 0 && (
            <div className="overflow-hidden rounded-lg border">
              <Table containerClassName="max-h-56 overflow-auto">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="font-normal text-muted-foreground text-left">Linha</TableHead>
                    <TableHead className="pl-5 font-normal text-muted-foreground">Data</TableHead>
                    <TableHead className="font-normal text-muted-foreground text-left">Ticker</TableHead>
                    <TableHead className="font-normal text-muted-foreground text-left">Op.</TableHead>
                    <TableHead className="font-normal text-muted-foreground text-right">Qtd.</TableHead>
                    <TableHead className="font-normal text-muted-foreground text-right">Preço</TableHead>
                    <TableHead className="font-normal text-muted-foreground text-right">Taxas</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.trades.map((t) => (
                    <TableRow key={t.line}>
                      <TableCell className="text-muted-foreground">{t.line}</TableCell>
                      <TableCell>{fmtDate(t.date)}</TableCell>
                      <TableCell className="font-mono">{t.ticker}</TableCell>
                      <TableCell>{t.side === "COMPRA" ? "Compra" : "Venda"}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtQty(t.quantity)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtBRL(t.price)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtBRL(t.fees)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}
      <div className="flex items-center gap-3">
        <Button
          disabled={pending || !preview || preview.errors.length > 0 || preview.trades.length === 0}
          onClick={() =>
            run(async () => {
              const r = await importTransactions(text);
              if (r.ok) setText("");
              return r;
            })
          }
        >
          {pending ? "Importando…" : `Importar ${preview?.trades.length ?? 0} operação(ões)`}
        </Button>
        <ActionMessage msg={msg} />
      </div>
    </div>
  );
}

export function TransactionsTable({ rows }: { rows: TransactionRow[] }) {
  const { pending, msg, run } = useAction();
  const [confirm, setConfirm] = useState<number | null>(null);
  if (!rows.length) return <p className="px-5 py-4 text-muted-foreground">Nenhuma operação registrada.</p>;
  return (
    <div>
      {msg && (
        <div className="px-5 pt-3">
          <ActionMessage msg={msg} />
        </div>
      )}
      <div>
        <Table containerClassName="max-h-[28rem] overflow-auto">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-5 font-normal text-muted-foreground">Data</TableHead>
              <TableHead className="font-normal text-muted-foreground text-left">Ticker</TableHead>
              <TableHead className="font-normal text-muted-foreground text-left">Operação</TableHead>
              <TableHead className="font-normal text-muted-foreground text-right">Quantidade</TableHead>
              <TableHead className="font-normal text-muted-foreground text-right">Preço</TableHead>
              <TableHead className="font-normal text-muted-foreground text-right">Taxas</TableHead>
              <TableHead className="font-normal text-muted-foreground text-right">Total</TableHead>
              <TableHead className="font-normal text-muted-foreground text-left">Nota</TableHead>
              <TableHead className="font-normal text-muted-foreground" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((t) => (
              <TableRow key={t.id}>
                <TableCell className="pl-5 tabular-nums">{fmtDate(t.date)}</TableCell>
                <TableCell className="font-mono font-semibold">
                  <Link href={`/acao/${t.ticker}`} className="hover:underline">
                    {t.ticker}
                  </Link>
                </TableCell>
                <TableCell className={cn(t.side === "VENDA" && "text-destructive")}>{t.side === "COMPRA" ? "Compra" : "Venda"}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtQty(t.quantity)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtBRL(t.price)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtBRL(t.fees)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtBRL(t.quantity * t.price + (t.side === "COMPRA" ? t.fees : -t.fees))}</TableCell>
                <TableCell className="max-w-40 truncate text-muted-foreground" title={t.note}>
                  {t.note === DEMO_EXAMPLE_NOTE ? <Badge variant="outline">exemplo</Badge> : t.note}
                </TableCell>
                <TableCell className="pr-5 text-right">
                  {confirm === t.id ? (
                    <span className="inline-flex items-center gap-1">
                      <Button size="sm" variant="destructive" disabled={pending} onClick={() => run(() => deleteTransaction(t.id))}>
                        Excluir
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>
                        Cancelar
                      </Button>
                    </span>
                  ) : (
                    <Button size="icon-sm" variant="ghost" aria-label={`Excluir operação de ${t.ticker}`} onClick={() => setConfirm(t.id)}>
                      <Trash2 />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
