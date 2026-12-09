import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { getActiveProfile, getTickerDetail } from "@/server/queries";
import { ArrowLeft } from "lucide-react";
import { DASH, fmtBRL, fmtDate, fmtMultiple, fmtNum, fmtPct, fmtVolume } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ListButtons } from "@/components/list-buttons";
import { LoadingBody, PageBody, PageHeader, Panel, Stat, Warnings } from "@/components/panel";
import { scoreTone } from "@/lib/score-tone";
import { SignalBadge } from "@/components/signal-badge";
import { DividendsTable, ThesisEditor } from "./client";
import { AnnualDividendsChart } from "./charts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const REGULARITY: Record<string, string> = { MENSAL: "mensal", TRIMESTRAL: "trimestral", SEMESTRAL: "semestral", ANUAL: "anual", IRREGULAR: "irregular" };

async function Content({ params }: { params: Promise<{ ticker: string }> }) {
  await connection();
  const { ticker } = await params;
  const profile = await getActiveProfile();
  if (!profile) return <p>Sem perfil de estratégia.</p>;
  const d = await getTickerDetail(ticker, profile);
  if (!d) notFound();
  const s = d.snapshot;
  const fin = s?.provenance.financials;
  const finNote = fin ? `${fin.source}, período até ${fmtDate(fin.at)}` : "Sem demonstrações da CVM";
  const annual = d.financials.filter((f) => f.kind === "ANNUAL").slice(-6);
  const ttm = d.financials.find((f) => f.kind === "TTM");
  const tone = (v: number | null | undefined) => (v === null || v === undefined ? "muted" : v >= 0 ? "good" : "bad");
  const sector = d.company?.sectorManual ?? d.company?.sector ?? "Sem setor";

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-baseline gap-x-3">
            <span className="font-mono">{d.ticker}</span>
            <span className="text-lg font-normal text-muted-foreground">{d.company?.name}</span>
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>
              {sector}
              {d.company?.sectorManual && " (correção manual)"} · B3: {d.company?.b3Sector ?? DASH}
            </span>
            <SignalBadge signal={s?.signal ?? null} />
            {!d.active && <span className="text-destructive">Sem negociação recente</span>}
            {d.item && <span>· Está {d.item.list === "CARTEIRA" ? `na carteira (${d.item.sector})` : "no radar"}</span>}
          </span>
        }
        actions={<ListButtons ticker={d.ticker} list={d.item?.list ?? null} />}
      />
      <PageBody>
      <Link href="/oportunidades" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Oportunidades
      </Link>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Cotação" value={fmtBRL(s?.price)} note={s?.priceDate ? `pregão de ${fmtDate(s.priceDate)}` : undefined} />
        <Stat label="Preço-teto" value={fmtBRL(s?.ceilingPrice)} note={s ? `yield mín. ${fmtPct(s.minYieldUsed)} · ${profile.name}` : undefined} />
        <Stat label="Margem até o teto" value={fmtPct(s?.margin, true)} tone={tone(s?.margin)} note="teto ÷ cotação − 1" />
        <Stat label="DY 12m" value={fmtPct(s?.dy12m)} note={s?.dividends12m != null ? `${fmtBRL(s.dividends12m, 4)} por ação` : undefined} />
        <Stat label={`DY médio ${profile.years}a`} value={fmtPct(s?.dyAvgN)} note={s ? `provento médio ${fmtBRL(s.avgDividendN, 4)}` : undefined} />
        <Stat label="Liquidez diária" value={fmtVolume(s?.avgVolume)} note="média de 21 pregões" />
      </div>

      {s && <Warnings items={s.warnings} />}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <Panel title="Score de dividendos" description={`Pesos do perfil ${profile.name}; componente sem dado sai da conta.`}>
          <div className="mb-4 flex items-center gap-3">
            <span className={cn("rounded-xl border px-3.5 py-1.5 text-4xl font-semibold tabular-nums", scoreTone(s?.score ?? null))}>
              {s?.score == null ? DASH : fmtNum(s.score)}
            </span>
            <span className="text-muted-foreground">de 100</span>
          </div>
          {s && (
            <ul className="space-y-3 text-sm">
              {s.scoreBreakdown.map((c) => (
                <li key={c.key}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-medium">
                      {c.label} <span className="text-sm font-normal text-muted-foreground">peso {c.weight}</span>
                    </span>
                    <span className="tabular-nums text-muted-foreground">{c.points === null ? "sem dado" : `${fmtNum(c.points)} pts → +${fmtNum(c.contribution, 1)}`}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                    {c.points !== null && <div className="h-full rounded-full bg-link" style={{ width: `${c.points}%` }} />}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{c.rule}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="space-y-6">
          <Panel title="Fundamentos" description={finNote}>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 xl:grid-cols-5">
              {(
                [
                  ["P/L", fmtMultiple(s?.pl), "valor de mercado ÷ lucro 12m"],
                  ["P/VP", fmtMultiple(s?.pvp, 2), "valor de mercado ÷ PL"],
                  ["ROE", fmtPct(s?.roe), "lucro 12m ÷ PL"],
                  ["Payout", fmtPct(s?.payout), "proventos 12m ÷ lucro 12m"],
                  [
                    s?.leverageKind === "PL" ? "Dív. líq./PL" : "Dív. líq./EBITDA",
                    s?.leverageKind === "PL" && s.leverage === null ? "n/a" : fmtMultiple(s?.leverage, 2),
                    s?.leverageKind === "PL" ? "banco/seguradora: dívida faz parte da operação" : "12 meses",
                  ],
                  ["CAGR lucro 5a", fmtPct(s?.earningsCagr5, true), "último exercício vs. 5 anos antes"],
                  ["Anos pagando", s?.yearsPaid10 == null ? DASH : `${s.yearsPaid10} de 10`, s?.regularity ? `pagamento ${REGULARITY[s.regularity]}` : undefined],
                  ["Corte recente", s?.yearsPaid10 == null ? DASH : s.cutYear ? `Sim, em ${s.cutYear}` : "Não", "queda > 25% em 5 anos"],
                  ["Valor de mercado", fmtVolume(s?.marketCap), "ações (B3) × cotação"],
                ] as [string, string, string | undefined][]
              ).map(([k, v, n]) => (
                <div key={k}>
                  <dt className="text-sm text-muted-foreground">{k}</dt>
                  <dd className="text-lg font-semibold tabular-nums">{v}</dd>
                  {n && <dd className="text-sm leading-snug text-muted-foreground">{n}</dd>}
                </div>
              ))}
            </dl>
          </Panel>

          {d.annualDividends.length > 0 && (
            <Panel title="Proventos por ano" description="Soma por ano da data-com, por ação, na base de ações atual (bruto, inclui JCP).">
              <AnnualDividendsChart data={d.annualDividends.slice(-11)} />
            </Panel>
          )}
        </div>
      </div>

      {(annual.length > 0 || ttm) && (
        <Panel title="Demonstrações (CVM)" description="Valores em R$ milhões. Lucro e PL atribuídos aos controladores; EBITDA = EBIT + depreciação e amortização (DFC)." flush>
          <div>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5 font-normal text-muted-foreground">Período</TableHead>
                  <TableHead className="font-normal text-muted-foreground text-right">Lucro líquido</TableHead>
                  <TableHead className="font-normal text-muted-foreground text-right">EBITDA</TableHead>
                  <TableHead className="font-normal text-muted-foreground text-right">Patrimônio líquido</TableHead>
                  <TableHead className="font-normal text-muted-foreground text-right">Dívida líquida</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...annual, ...(ttm && ttm.statement === "ITR" ? [ttm] : [])].map((f) => (
                  <TableRow key={f.kind + f.periodEnd}>
                    <TableCell className="pl-5">
                      {f.kind === "TTM" ? `12 meses até ${fmtDate(f.periodEnd)}` : `Exercício ${f.periodEnd.slice(0, 4)}`}
                    </TableCell>
                    {[f.netIncome, f.ebitda, f.equity, f.netDebt].map((v, i) => (
                      <TableCell key={i} className={cn("text-right tabular-nums", v !== null && v < 0 && "text-destructive")}>
                        {v === null ? DASH : fmtNum(v / 1e6)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Panel>
      )}

      {d.item && (
        <Panel title="Tese">
          <ThesisEditor ticker={d.ticker} initial={d.item.thesis} />
        </Panel>
      )}

      <Panel
        title="Histórico de proventos"
        description={
          <>
            Valores brutos por ação (JCP antes do IR). &quot;Ajustado&quot; = na base de ações atual, após desdobramentos e grupamentos. Uma distribuição é
            extraordinária quando, sozinha, supera {profile.extraordinaryFactor.toLocaleString("pt-BR")}× o total anual típico. Você pode forçar a decisão; ela vale
            para todos os proventos da mesma data-com e é mantida nas próximas ingestões.
            {profile.excludeExtraordinary ? " O perfil ativo exclui extraordinários do preço-teto." : " O perfil ativo inclui extraordinários no preço-teto."}
          </>
        }
      >
        {d.splits.length > 0 && (
          <p className="mb-4">
            Eventos societários:{" "}
            {d.splits.map((x) => `${x.kind.toLowerCase()} em ${fmtDate(x.comDate)} (×${x.multiplier.toLocaleString("pt-BR", { maximumFractionDigits: 4 })})`).join(" · ")}
          </p>
        )}
        <DividendsTable dividends={d.dividends} />
      </Panel>
      </PageBody>
    </>
  );
}

export default function Page({ params }: PageProps<"/acao/[ticker]">) {
  return (
    <Suspense
      fallback={
        <PageBody>
          <LoadingBody cards={6} />
        </PageBody>
      }
    >
      <Content params={params} />
    </Suspense>
  );
}
