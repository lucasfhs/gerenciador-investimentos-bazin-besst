import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, BellRing } from "lucide-react";
import { prisma } from "@/lib/db";
import { todaySP } from "@/domain/dates";
import { getActiveProfile, getOpportunities } from "@/server/queries";
import { getInvestments } from "@/server/investments";
import { getAlerts } from "@/server/user-data";
import { DASH, fmtBRL, fmtDate, fmtPct } from "@/lib/format";
import { cn } from "@/lib/utils";
import { LoadingBody, PageBody, PageHeader, Panel, Stat } from "@/components/panel";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScoreBadge } from "@/components/score-badge";
import { SignalBadge } from "@/components/signal-badge";

const TYPE: Record<string, string> = { DIVIDENDO: "Dividendo", JCP: "JCP", RENDIMENTO: "Rendimento", RESTITUICAO: "Restituição", OUTRO: "Outro" };

function More({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-sm font-medium text-link hover:underline">
      {children}
      <ArrowRight className="size-3" />
    </Link>
  );
}

async function Dashboard() {
  await connection();
  const profile = await getActiveProfile();
  if (!profile) return <p>Nenhum perfil de estratégia. Rode <code>npm run setup</code>.</p>;
  const today = todaySP();
  const [rows, inv, alerts] = await Promise.all([
    getOpportunities(profile),
    getInvestments(profile),
    getAlerts({ unreadOnly: true, take: 4 }),
  ]);
  if (rows.length === 0) return <p>Sem dados ainda. Rode <code>npm run ingest -- full</code>.</p>;
  const watched = rows.filter((r) => r.list !== null);
  const upcoming = await prisma.dividend.findMany({
    where: { ticker: { in: watched.map((r) => r.ticker) }, OR: [{ comDate: { gte: today } }, { paymentDate: { gte: today } }] },
    orderBy: { comDate: "asc" },
    take: 60,
  });
  const nextEvents = upcoming
    .flatMap((d) => [
      ...(d.comDate >= today ? [{ d, kind: "Data-com", date: d.comDate }] : []),
      ...(d.paymentDate && d.paymentDate >= today ? [{ d, kind: "Pagamento", date: d.paymentDate }] : []),
    ])
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, 7);

  const carteira = rows.filter((r) => r.list === "CARTEIRA").sort((a, b) => (b.margin ?? -9) - (a.margin ?? -9));
  const ideas = rows
    .filter((r) => r.signal === "ABAIXO" && r.list !== "CARTEIRA" && r.score !== null && (r.avgVolume ?? 0) >= 1e6)
    .sort((a, b) => b.score! - a.score!)
    .slice(0, 7);
  const belowOutside = rows.filter((r) => r.signal === "ABAIXO" && r.list !== "CARTEIRA").length;
  const carteiraBelow = carteira.filter((r) => r.signal === "ABAIXO").length;
  const hasPositions = inv.positions.some((p) => p.quantity > 0);
  const t = inv.totals;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {hasPositions ? (
          <>
            <Stat label="Patrimônio" value={fmtBRL(t.marketValue)} note={t.cost > 0 ? `${fmtPct(t.pnl / t.cost, true)} sobre o investido` : undefined} tone={undefined} />
            <Stat label="Renda passiva 12m" value={fmtBRL(t.dividends12m)} note={`≈ ${fmtBRL(t.dividends12m / 12)}/mês`} />
            <Stat label="Projeção próximos 12m" value={fmtBRL(t.projected12m)} note="declarado + estimado" />
          </>
        ) : (
          <Link href="/investimentos" className="col-span-2 flex flex-col justify-center rounded-xl border border-dashed bg-card px-5 py-5 transition-colors hover:border-foreground/30 md:col-span-3">
            <div className="flex items-center gap-2 font-medium">
              Registre suas compras <ArrowRight className="size-4" />
            </div>
            <div className="mt-1 text-sm text-muted-foreground">Patrimônio, renda passiva e projeção aparecem aqui assim que houver posições em Meus investimentos.</div>
          </Link>
        )}
        <Stat label="Carteira abaixo do teto" value={`${carteiraBelow} de ${carteira.length}`} note={`perfil ${profile.name}`} tone={carteiraBelow ? "good" : "muted"} />
        <Stat label="Oportunidades fora da carteira" value={String(belowOutside)} note="abaixo do teto, toda a B3" />
      </div>

      {alerts.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-link/30 bg-link/8 px-5 py-3.5 text-sm">
          <BellRing className="size-4 text-link" />
          {alerts.map((a) => (
            <span key={a.id}>
              <strong className="font-mono">{a.ticker}</strong> cruzou o teto em {fmtDate(a.date)}
            </span>
          ))}
          <span className="ml-auto">
            <More href="/alertas">Ver alertas</More>
          </span>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Panel title="Carteira perene vs. preço-teto" description="Ordenada pela margem até o teto." actions={<More href="/carteira">Carteira</More>} flush>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5 text-muted-foreground">Ação</TableHead>
                <TableHead className="text-right text-muted-foreground">Cotação / teto</TableHead>
                <TableHead className="text-muted-foreground">Margem até o teto</TableHead>
                <TableHead className="pr-5 text-right text-muted-foreground">Sinal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {carteira.map((r) => (
                <TableRow key={r.ticker}>
                  <TableCell className="py-2.5 pl-5">
                    <Link href={`/acao/${r.ticker}`} className="font-mono font-semibold hover:underline">
                      {r.ticker}
                    </Link>
                    <div className="text-sm text-muted-foreground">{r.sector}</div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <div>{fmtBRL(r.price)}</div>
                    <div className="text-sm text-muted-foreground">teto {fmtBRL(r.ceilingPrice)}</div>
                  </TableCell>
                  <TableCell className="w-56">
                    <MarginBar margin={r.margin} />
                  </TableCell>
                  <TableCell className="pr-5 text-right">
                    <SignalBadge signal={r.signal} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>

        <div className="space-y-6">
          <Panel
            title="Ideias fora da carteira"
            description="Abaixo do teto, liquidez ≥ R$ 1 mi/dia, maior score primeiro."
            actions={<More href="/oportunidades">Oportunidades</More>}
            flush
          >
            {ideas.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted-foreground">Nenhuma no momento.</p>
            ) : (
              <ul>
                {ideas.map((r) => (
                  <li key={r.ticker} className="flex items-center gap-3 border-b px-5 py-3 last:border-0">
                    <ScoreBadge score={r.score} components={r.scoreBreakdown} />
                    <div className="min-w-0 flex-1">
                      <Link href={`/acao/${r.ticker}`} className="font-mono font-semibold hover:underline">
                        {r.ticker}
                      </Link>
                      <div className="truncate text-sm text-muted-foreground">{r.sector ?? DASH}</div>
                    </div>
                    <div className="text-right text-sm tabular-nums">
                      <div className="font-medium text-success">{fmtPct(r.margin, true)}</div>
                      <div className="text-muted-foreground">DY {fmtPct(r.dyAvgN)}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Próximos proventos" description="Carteira e radar." actions={<More href="/calendario">Calendário</More>} flush>
            {nextEvents.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted-foreground">Nenhum anúncio com data futura.</p>
            ) : (
              <ul>
                {nextEvents.map((e) => (
                  <li key={`${e.d.id}${e.kind}`} className="flex items-center gap-3 border-b px-5 py-3 last:border-0">
                    <span className="w-14 font-semibold tabular-nums">{fmtDate(e.date).slice(0, 5)}</span>
                    <Badge variant={e.kind === "Data-com" ? "warning" : "success"}>{e.kind}</Badge>
                    <span className="font-mono font-semibold">{e.d.ticker}</span>
                    <span className="ml-auto text-sm text-muted-foreground tabular-nums">
                      {TYPE[e.d.type] ?? e.d.type} {fmtBRL(e.d.value, 4)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

/** Margem até o teto como barra centrada em zero (−50% a +50%), com o número ao lado. */
function MarginBar({ margin }: { margin: number | null }) {
  if (margin === null) return <span className="text-xs text-muted-foreground">{DASH}</span>;
  const w = Math.min(50, Math.abs(margin) * 100);
  const positive = margin >= 0;
  return (
    <div className="flex items-center gap-2">
      <div className="relative h-2 flex-1 rounded-full bg-muted">
        <div className="absolute top-0 left-1/2 h-full w-px bg-foreground/25" />
        <div
          className={cn("absolute top-0 h-full rounded-full", positive ? "left-1/2 bg-success" : "right-1/2 bg-destructive")}
          style={{ width: `${w}%` }}
        />
      </div>
      <span className={cn("w-16 text-right text-sm font-medium tabular-nums", positive ? "text-success" : "text-destructive")}>
        {fmtPct(margin, true)}
      </span>
    </div>
  );
}

export default function Home() {
  return (
    <>
      <PageHeader title="Visão geral" description="Sua carteira perene, a renda passiva e o que está abaixo do preço-teto hoje." />
      <PageBody>
        <Suspense fallback={<LoadingBody cards={5} />}>
          <Dashboard />
        </Suspense>
      </PageBody>
    </>
  );
}
