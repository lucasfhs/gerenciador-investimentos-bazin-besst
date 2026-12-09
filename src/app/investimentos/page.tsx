import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getActiveProfile } from "@/server/queries";
import { getInvestments } from "@/server/investments";
import { getUserData } from "@/server/user-data";
import { DASH, fmtBRL, fmtDate, fmtPct, fmtQty } from "@/lib/format";
import { cn } from "@/lib/utils";
import { LoadingBody, PageBody, PageHeader, Panel, Stat, Warnings } from "@/components/panel";
import { Badge } from "@/components/ui/badge";
import { SignalBadge } from "@/components/signal-badge";
import { IncomeChart } from "./charts";
import { CsvImport, TradeForm, TransactionsTable } from "./client";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Meus investimentos" };

const TYPE_LABEL: Record<string, string> = { DIVIDENDO: "Dividendo", JCP: "JCP", RENDIMENTO: "Rendimento", OUTRO: "Outro" };

async function Content() {
  await connection();
  const profile = await getActiveProfile();
  if (!profile) return <p>Sem perfil de estratégia.</p>;
  const [inv, user] = await Promise.all([getInvestments(profile), getUserData()]);
  const items = [...user.items].sort((a, b) => a.ticker.localeCompare(b.ticker));
  const open = inv.positions.filter((p) => p.quantity > 0);
  const t = inv.totals;
  const thisMonth = inv.today.slice(0, 7);
  const tone = (v: number) => (v >= 0 ? "good" : "bad");
  const taxNote = inv.taxesConfigured
    ? `Líquido de IR: dividendos ${fmtPct(inv.taxes.DIVIDENDO ?? 0)}, JCP ${fmtPct(inv.taxes.JCP ?? 0)}`
    : "Valores brutos: defina as alíquotas de IR em Configurações";
  const recent = inv.received.slice(0, 40);

  return (
    <div className="space-y-6">
      <Warnings items={inv.warnings} />

      {open.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
            <Stat label="Patrimônio" value={fmtBRL(t.marketValue)} note="valor de mercado das posições" />
            <Stat label="Investido" value={fmtBRL(t.cost)} note="custo com taxas (preço médio)" />
            <Stat label="Resultado" value={fmtBRL(t.pnl)} tone={tone(t.pnl)} note={t.cost > 0 ? `${fmtPct(t.pnl / t.cost, true)} · realizado ${fmtBRL(t.realized)}` : undefined} />
            <Stat label="Proventos 12m" value={fmtBRL(t.dividends12m)} note={`desde o início: ${fmtBRL(t.dividendsAll)}`} />
            <Stat label="Renda mensal média" value={fmtBRL(t.dividends12m / 12)} note="últimos 12 meses ÷ 12" />
            <Stat label="Projeção 12m" value={fmtBRL(t.projected12m)} note={`≈ ${fmtBRL(t.projected12m / 12)}/mês · declarado + estimado`} />
          </div>

          <Panel
            title="Renda mensal"
            description={
              <>
                {taxNote}. Recebido = pago até hoje (pela data de pagamento). Declarado = anunciado e ainda não pago. Estimado = o mesmo mês do ano anterior
                repetido com a posição atual, sem extraordinários. Proventos sem data de pagamento na fonte entram na data-com.
              </>
            }
          >
            <IncomeChart data={inv.months} currentMonth={thisMonth} />
          </Panel>

          <Panel title="Posições" description="Quantidades e preço médio na base de ações atual (após desdobramentos e grupamentos)." flush>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-5 font-normal text-muted-foreground">Ticker</TableHead>
                    <TableHead className="font-normal text-muted-foreground text-right">Quantidade</TableHead>
                    <TableHead className="font-normal text-muted-foreground text-right">Preço médio</TableHead>
                    <TableHead className="font-normal text-muted-foreground text-right">Cotação</TableHead>
                    <TableHead className="font-normal text-muted-foreground text-right">Valor</TableHead>
                    <TableHead className="font-normal text-muted-foreground text-right">Resultado</TableHead>
                    <TableHead className="font-normal text-muted-foreground text-right">Peso</TableHead>
                    <TableHead className="font-normal text-muted-foreground text-right" title="Proventos líquidos pagos desde a primeira compra">
                      Proventos recebidos
                    </TableHead>
                    <TableHead className="font-normal text-muted-foreground text-right" title="Proventos por ação dos últimos 12 meses ÷ preço médio">
                      Yield on cost
                    </TableHead>
                    <TableHead className="font-normal text-muted-foreground text-left">Sinal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {open.map((p) => (
                    <TableRow key={p.ticker}>
                      <TableCell className="py-3 pl-5">
                        <Link href={`/acao/${p.ticker}`} className="font-mono font-semibold hover:underline">
                          {p.ticker}
                        </Link>
                        <div className="max-w-48 truncate text-sm text-muted-foreground">{p.company}</div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{fmtQty(p.quantity)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtBRL(p.avgPrice)}</TableCell>
                      <TableCell className="text-right tabular-nums" title={p.priceDate ? `pregão de ${fmtDate(p.priceDate)}` : undefined}>
                        {fmtBRL(p.price)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{fmtBRL(p.marketValue)}</TableCell>
                      <TableCell className={cn("text-right tabular-nums", p.pnl !== null && (p.pnl >= 0 ? "text-success" : "text-destructive"))}>
                        {fmtBRL(p.pnl)}
                        <div className="text-sm">{fmtPct(p.pnlPct, true)}</div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{p.list === "CARTEIRA" ? fmtPct(p.weight) : <span className="text-sm text-muted-foreground">fora da carteira</span>}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtBRL(p.dividendsReceived)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtPct(p.yieldOnCost)}</TableCell>
                      <TableCell>
                        <SignalBadge signal={p.signal} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Panel>
        </>
      )}

      {open.length === 0 && (
        <div className="rounded-xl border border-dashed bg-card p-8">
          <p className="text-lg font-semibold">Nenhuma posição ainda.</p>
          <p className="mt-1 text-muted-foreground">
            Registre suas compras abaixo, uma a uma ou por CSV. A partir delas o app calcula preço médio, resultado, proventos recebidos (cruzando a data-com com
            a sua posição), yield on cost, a renda mensal e o peso atual de cada ação na <Link href="/carteira" className="underline">Carteira</Link>.
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Nova operação">
          <TradeForm today={inv.today} tickers={items.map((i) => i.ticker)} />
        </Panel>
        <Panel title="Importar CSV">
          <CsvImport today={inv.today} />
        </Panel>
      </div>

      <Panel title="Operações" description={`${inv.transactions.length} registrada(s)`} flush>
        <TransactionsTable rows={inv.transactions} />
      </Panel>

      {recent.length > 0 && (
        <Panel title="Proventos da posição" description={`${taxNote}. Os mais recentes primeiro (inclui anunciados a receber).`} flush>
          <div>
            <Table containerClassName="max-h-[28rem] overflow-auto">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5 font-normal text-muted-foreground">Pagamento</TableHead>
                  <TableHead className="font-normal text-muted-foreground text-left">Data-com</TableHead>
                  <TableHead className="pl-5 font-normal text-muted-foreground">Ticker</TableHead>
                  <TableHead className="font-normal text-muted-foreground text-left">Tipo</TableHead>
                  <TableHead className="font-normal text-muted-foreground text-right">Ações</TableHead>
                  <TableHead className="font-normal text-muted-foreground text-right">Bruto</TableHead>
                  <TableHead className="font-normal text-muted-foreground text-right">IR</TableHead>
                  <TableHead className="font-normal text-muted-foreground text-right">Líquido</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recent.map((r, i) => {
                  const future = r.payDate.toISOString() > inv.today;
                  return (
                    <TableRow key={i} className={cn("border-t", future && "bg-muted/40")}>
                      <TableCell className="tabular-nums">
                        {r.estimatedPayment ? <span title="Fonte sem data de pagamento: usamos a data-com">{DASH}</span> : fmtDate(r.payDate)}
                        {future && (
                          <Badge variant="info" className="ml-2">
                            a receber
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="tabular-nums">{fmtDate(r.comDate)}</TableCell>
                      <TableCell className="font-mono">{r.ticker}</TableCell>
                      <TableCell>
                        {TYPE_LABEL[r.type] ?? r.type}
                        {r.extraordinary && (
                          <Badge variant="warning" className="ml-2">
                            extra
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{fmtQty(r.quantity)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtBRL(r.gross)}</TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">{fmtBRL(r.tax)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtBRL(r.net)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Panel>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <>
      <PageHeader title="Meus investimentos" description="Posições, proventos recebidos e renda passiva, calculados a partir das suas operações." />
      <PageBody>
        <Suspense fallback={<LoadingBody />}>
          <Content />
        </Suspense>
      </PageBody>
    </>
  );
}
