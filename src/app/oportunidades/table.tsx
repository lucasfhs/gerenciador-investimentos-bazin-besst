"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, Columns3, Search, SlidersHorizontal, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Toggle } from "@/components/ui/toggle";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Num, type Source } from "@/components/num";
import { ListButtons } from "@/components/list-buttons";
import { ScoreBadge } from "@/components/score-badge";
import { SignalBadge } from "@/components/signal-badge";
import { useLocalStorage } from "@/components/use-local-storage";
import { DASH, fmtBRL, fmtMultiple, fmtPct, fmtVolume } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { OpportunityRow } from "@/server/queries";

const SIGNAL_ORDER = { ABAIXO: 0, PERTO: 1, ACIMA: 2 } as const;
const REGULARITY: Record<string, string> = { MENSAL: "Mensal", TRIMESTRAL: "Trimestral", SEMESTRAL: "Semestral", ANUAL: "Anual", IRREGULAR: "Irregular" };

interface Ctx {
  r: OpportunityRow;
  years: number;
  priceSrc?: Source;
  divSrc?: Source;
  sectorSrc?: Source;
  finSrc?: Source;
}

interface Column {
  id: string;
  label: string;
  align?: "left" | "right";
  hint?: string;
  /** Valor para ordenação; ausente = coluna não ordenável. */
  sort?: (r: OpportunityRow) => string | number | null;
  /** Direção inicial ao clicar (texto sobe, número desce). */
  asc?: boolean;
  defaultVisible: boolean;
  /** Ticker não pode ser escondido. */
  fixed?: boolean;
  cell: (c: Ctx) => ReactNode;
}

const COLUMNS: Column[] = [
  {
    id: "ticker",
    label: "Ticker",
    align: "left",
    sort: (r) => r.ticker,
    asc: true,
    defaultVisible: true,
    fixed: true,
    cell: ({ r }) => (
      <Link href={`/acao/${r.ticker}`} className="font-mono font-semibold hover:underline">
        {r.ticker}
      </Link>
    ),
  },
  {
    id: "company",
    label: "Empresa",
    align: "left",
    sort: (r) => r.company,
    asc: true,
    defaultVisible: true,
    cell: ({ r }) => (
      <span className="block max-w-56 truncate text-muted-foreground" title={r.company}>
        {r.company}
      </span>
    ),
  },
  {
    id: "sector",
    label: "Setor",
    align: "left",
    sort: (r) => r.sector,
    asc: true,
    defaultVisible: true,
    cell: ({ r, sectorSrc }) => (
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        <Num text={r.sector ?? DASH} sources={[sectorSrc]} note={r.b3Sector ? `B3: ${r.b3Sector}` : undefined} missingReason="Setor não informado pela B3" className="no-underline" />
        {r.perennial && (
          <Badge variant="outline" className="h-5 px-1.5 text-xs" title="Setor perene (BESST)">
            BESST
          </Badge>
        )}
      </span>
    ),
  },
  {
    id: "score",
    label: "Score",
    sort: (r) => r.score,
    defaultVisible: true,
    hint: "0–100: DY, consistência, payout, ROE, endividamento e margem. Passe o mouse para ver a conta.",
    cell: ({ r }) => <ScoreBadge score={r.score} components={r.scoreBreakdown} />,
  },
  { id: "price", label: "Cotação", sort: (r) => r.price, defaultVisible: true, cell: ({ r, priceSrc }) => <Num text={fmtBRL(r.price)} sources={[priceSrc]} missingReason="Sem cotação" /> },
  {
    id: "dy12m",
    label: "DY 12m",
    sort: (r) => r.dy12m,
    defaultVisible: true,
    cell: ({ r, divSrc, priceSrc }) => (
      <Num
        text={fmtPct(r.dy12m)}
        sources={[divSrc, priceSrc]}
        note={r.dividends12m !== null ? `Proventos 12m: ${fmtBRL(r.dividends12m, 4)} por ação (dividendos + JCP brutos)` : undefined}
        missingReason="Proventos não consultados"
      />
    ),
  },
  {
    id: "dyAvgN",
    label: "DY médio",
    sort: (r) => r.dyAvgN,
    defaultVisible: true,
    hint: "Média dos anos-calendário do perfil: proventos do ano ÷ fechamento do último pregão do ano",
    cell: ({ r, divSrc, priceSrc }) => <Num text={fmtPct(r.dyAvgN)} sources={[divSrc, priceSrc]} missingReason="Sem preço de fim de ano ou sem proventos" />,
  },
  {
    id: "ceiling",
    label: "Preço-teto",
    sort: (r) => r.ceilingPrice,
    defaultVisible: true,
    cell: ({ r, divSrc, years }) => (
      <Num
        text={fmtBRL(r.ceilingPrice)}
        sources={[divSrc]}
        note={r.avgDividendN !== null ? `Provento médio ${years}a: ${fmtBRL(r.avgDividendN, 4)} ÷ yield mínimo ${fmtPct(r.minYieldUsed)} · ${r.yearsWithData} de ${years} anos com pagamento` : undefined}
        missingReason="Sem histórico de proventos"
      />
    ),
  },
  {
    id: "margin",
    label: "Margem",
    sort: (r) => r.margin,
    defaultVisible: true,
    cell: ({ r, divSrc, priceSrc }) => (
      <span className={cn("font-medium", r.margin !== null && (r.margin >= 0 ? "text-success" : "text-destructive"))}>
        <Num text={fmtPct(r.margin, true)} sources={[divSrc, priceSrc]} note="Preço-teto ÷ cotação − 1" />
      </span>
    ),
  },
  { id: "signal", label: "Sinal", align: "left", sort: (r) => (r.signal ? SIGNAL_ORDER[r.signal] : null), asc: true, defaultVisible: true, cell: ({ r }) => <SignalBadge signal={r.signal} /> },
  {
    id: "pl",
    label: "P/L",
    sort: (r) => r.pl,
    defaultVisible: true,
    hint: "Valor de mercado ÷ lucro dos últimos 12 meses (controladores)",
    cell: ({ r, finSrc, priceSrc }) => <Num text={fmtMultiple(r.pl)} sources={[finSrc, priceSrc]} missingReason="Sem lucro ou número de ações" note={r.pl !== null && r.pl < 0 ? "Prejuízo nos últimos 12 meses" : undefined} />,
  },
  { id: "pvp", label: "P/VP", sort: (r) => r.pvp, defaultVisible: false, cell: ({ r, finSrc, priceSrc }) => <Num text={fmtMultiple(r.pvp, 2)} sources={[finSrc, priceSrc]} missingReason="Sem patrimônio líquido positivo" /> },
  { id: "roe", label: "ROE", sort: (r) => r.roe, defaultVisible: true, cell: ({ r, finSrc }) => <Num text={fmtPct(r.roe)} sources={[finSrc]} note="Lucro 12m ÷ patrimônio líquido dos controladores" missingReason="Sem lucro ou patrimônio" /> },
  {
    id: "payout",
    label: "Payout",
    sort: (r) => r.payout,
    defaultVisible: true,
    cell: ({ r, finSrc, divSrc }) => (
      <Num text={fmtPct(r.payout)} sources={[finSrc, divSrc]} note="Proventos 12m × nº de ações ÷ lucro 12m" missingReason="Lucro negativo ou dado ausente" />
    ),
  },
  {
    id: "leverage",
    label: "Dív. líq.",
    sort: (r) => r.leverage,
    defaultVisible: true,
    hint: "Dívida líquida ÷ EBITDA (empresas) ou ÷ PL (bancos e seguradoras)",
    cell: ({ r, finSrc }) =>
      r.leverageKind === "PL" && r.leverage === null ? (
        <span className="text-muted-foreground" title="Bancos e seguradoras: dívida faz parte da operação">n/a</span>
      ) : (
        <Num
          text={r.leverage === null ? DASH : `${fmtMultiple(r.leverage, 2)}${r.leverageKind === "PL" ? " PL" : ""}`}
          sources={[finSrc]}
          note={r.leverageKind === "EBITDA" ? "(Empréstimos + debêntures − caixa e aplicações) ÷ (EBIT + depreciação), 12 meses" : "Dívida líquida ÷ PL"}
          missingReason="EBITDA negativo ou sem dívida informada"
        />
      ),
  },
  { id: "cagr", label: "CAGR lucro 5a", sort: (r) => r.earningsCagr5, defaultVisible: false, cell: ({ r, finSrc }) => <Num text={fmtPct(r.earningsCagr5, true)} sources={[finSrc]} missingReason="Lucro negativo em um dos extremos" /> },
  {
    id: "years10",
    label: "Anos pagos",
    sort: (r) => r.yearsPaid10,
    defaultVisible: true,
    hint: "Anos com proventos entre os últimos 10 anos-calendário completos",
    cell: ({ r, divSrc }) => (
      <Num
        text={r.yearsPaid10 === null ? DASH : `${r.yearsPaid10}/10`}
        sources={[divSrc]}
        note={[r.cutYear ? `Corte em ${r.cutYear}` : "Sem corte > 25% nos últimos 5 anos", r.regularity ? `Pagamento ${REGULARITY[r.regularity].toLowerCase()}` : null].filter(Boolean).join(" · ")}
        missingReason="Proventos não consultados"
        className={r.cutYear ? "text-amber-700 dark:text-warning" : undefined}
      />
    ),
  },
  { id: "marketCap", label: "Valor de mercado", sort: (r) => r.marketCap, defaultVisible: false, cell: ({ r, priceSrc }) => <Num text={fmtVolume(r.marketCap)} sources={[priceSrc]} note="Σ ações de cada classe (cadastro B3) × cotação" missingReason="Sem número de ações" /> },
  { id: "volume", label: "Liquidez", sort: (r) => r.avgVolume, defaultVisible: true, hint: "Volume financeiro médio dos últimos 21 pregões", cell: ({ r, priceSrc }) => <Num text={fmtVolume(r.avgVolume)} sources={[priceSrc]} missingReason="Sem volume recente" /> },
  {
    id: "warnings",
    label: "Avisos",
    align: "left",
    sort: (r) => r.warnings.length,
    defaultVisible: true,
    cell: ({ r }) =>
      r.warnings.length > 0 && (
        <Tooltip>
          <TooltipTrigger render={<span />} className="inline-flex cursor-help items-center gap-1 text-amber-600 dark:text-warning">
            <AlertTriangle className="size-4" />
            <span className="text-sm tabular-nums">{r.warnings.length}</span>
          </TooltipTrigger>
          <TooltipContent className="flex-col items-start text-left">
            {r.warnings.map((w) => (
              <span key={w}>• {w}</span>
            ))}
          </TooltipContent>
        </Tooltip>
      ),
  },
  {
    id: "list",
    label: "Carteira / radar",
    align: "left",
    defaultVisible: true,
    cell: ({ r }) =>
      r.list === "CARTEIRA" ? (
        <Badge variant="secondary">Na carteira</Badge>
      ) : (
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          {r.list === "RADAR" && <Badge variant="outline">Radar</Badge>}
          <ListButtons ticker={r.ticker} list={r.list} compact />
        </span>
      ),
  },
];

const DEFAULT_VISIBLE = COLUMNS.filter((c) => c.defaultVisible).map((c) => c.id);
const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-sm font-normal text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

const ALL = "__todos";

export function OpportunitiesTable({ rows, years }: { rows: OpportunityRow[]; years: number }) {
  const [query, setQuery] = useState("");
  const [sector, setSector] = useState(ALL);
  const [onlyPerennial, setOnlyPerennial] = useState(false);
  const [onlyBelow, setOnlyBelow] = useState(false);
  const [onlyOutside, setOnlyOutside] = useState(false);
  const [minDy, setMinDy] = useState("");
  const [minVolume, setMinVolume] = useState("");
  const [minYears, setMinYears] = useState("");
  const [maxLeverage, setMaxLeverage] = useState("");
  const [minScore, setMinScore] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [visible, setVisible] = useLocalStorage<string[]>("oportunidades.colunas", DEFAULT_VISIBLE);
  const [sort, setSort] = useState<{ id: string; dir: 1 | -1 }>({ id: "score", dir: -1 });

  const sectors = useMemo(() => [...new Set(rows.map((r) => r.sector).filter((s): s is string => !!s))].sort((a, b) => a.localeCompare(b, "pt-BR")), [rows]);
  const cols = COLUMNS.filter((c) => c.fixed || visible.includes(c.id));

  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase();
    const dyMin = num(minDy);
    const volMin = num(minVolume);
    const yMin = num(minYears);
    const levMax = num(maxLeverage);
    const sMin = num(minScore);
    const out = rows.filter((r) => {
      if (q && !r.ticker.includes(q) && !r.company.toUpperCase().includes(q)) return false;
      if (sector !== ALL && r.sector !== sector) return false;
      if (onlyPerennial && !r.perennial) return false;
      if (onlyBelow && r.signal !== "ABAIXO") return false;
      if (onlyOutside && r.list === "CARTEIRA") return false;
      if (dyMin !== null && !(r.dy12m !== null && r.dy12m >= dyMin / 100)) return false;
      if (volMin !== null && !(r.avgVolume !== null && r.avgVolume >= volMin * 1000)) return false;
      if (yMin !== null && !(r.yearsPaid10 !== null && r.yearsPaid10 >= yMin)) return false;
      // Bancos/seguradoras sem dívida financeira separada passam no filtro de endividamento (não se aplica).
      if (levMax !== null && !(r.leverage === null ? r.leverageKind === "PL" : r.leverage <= levMax)) return false;
      if (sMin !== null && !(r.score !== null && r.score >= sMin)) return false;
      return true;
    });
    const col = COLUMNS.find((c) => c.id === sort.id);
    if (!col?.sort) return out;
    const get = col.sort;
    return out.sort((a, b) => {
      const va = get(a);
      const vb = get(b);
      if (va === null && vb === null) return a.ticker.localeCompare(b.ticker);
      if (va === null) return 1; // faltantes sempre no fim
      if (vb === null) return -1;
      if (typeof va === "string" && typeof vb === "string") return sort.dir * va.localeCompare(vb, "pt-BR");
      return sort.dir * ((va as number) - (vb as number));
    });
  }, [rows, query, sector, onlyPerennial, onlyBelow, onlyOutside, minDy, minVolume, minYears, maxLeverage, minScore, sort]);

  const below = filtered.filter((r) => r.signal === "ABAIXO").length;
  const opportunities = filtered.filter((r) => r.signal === "ABAIXO" && r.list !== "CARTEIRA").length;
  const advancedCount = [minYears, maxLeverage, minScore, minVolume].filter((x) => x.trim() !== "").length;
  const anyFilter = query || sector !== ALL || onlyPerennial || onlyBelow || onlyOutside || minDy || advancedCount > 0;
  const clear = () => {
    setQuery("");
    setSector(ALL);
    setOnlyPerennial(false);
    setOnlyBelow(false);
    setOnlyOutside(false);
    setMinDy("");
    setMinVolume("");
    setMinYears("");
    setMaxLeverage("");
    setMinScore("");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar ticker ou empresa" className="w-64 pl-9" aria-label="Buscar" />
        </div>
        <Select value={sector} onValueChange={(v) => setSector(String(v ?? ALL))} items={[{ value: ALL, label: "Todos os setores" }, ...sectors.map((s) => ({ value: s, label: s }))]}>
          <SelectTrigger className="w-56" aria-label="Setor">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos os setores</SelectItem>
            {sectors.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="relative">
          <Input value={minDy} onChange={(e) => setMinDy(e.target.value)} inputMode="decimal" placeholder="DY 12m mín." className="w-36 pr-8" aria-label="DY 12 meses mínimo em %" />
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">%</span>
        </div>
        <Toggle variant="outline" pressed={onlyPerennial} onPressedChange={setOnlyPerennial}>
          Só BESST
        </Toggle>
        <Toggle variant="outline" pressed={onlyBelow} onPressedChange={setOnlyBelow}>
          Abaixo do teto
        </Toggle>
        <Toggle variant="outline" pressed={onlyOutside} onPressedChange={setOnlyOutside}>
          Fora da carteira
        </Toggle>
        <Toggle variant="outline" pressed={showAdvanced} onPressedChange={setShowAdvanced}>
          <SlidersHorizontal />
          Avançado{advancedCount ? ` · ${advancedCount}` : ""}
        </Toggle>
        {anyFilter && (
          <Button variant="ghost" onClick={clear}>
            <X /> Limpar
          </Button>
        )}
        <div className="ml-auto">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" />}>
              <Columns3 /> Colunas
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Colunas visíveis</DropdownMenuLabel>
                {COLUMNS.filter((c) => !c.fixed).map((c) => (
                  <DropdownMenuCheckboxItem
                    key={c.id}
                    checked={visible.includes(c.id)}
                    closeOnClick={false}
                    onCheckedChange={(on) => setVisible(on ? [...visible, c.id] : visible.filter((v) => v !== c.id))}
                  >
                    {c.label}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setVisible(DEFAULT_VISIBLE)}>Restaurar padrão</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {showAdvanced && (
        <div className="flex flex-wrap items-end gap-4 rounded-xl border bg-card p-4">
          <Field label="Anos mínimos pagando (de 10)">
            <Input value={minYears} onChange={(e) => setMinYears(e.target.value)} inputMode="numeric" placeholder="ex.: 8" className="w-36" />
          </Field>
          <Field label="Dívida líq./EBITDA máxima">
            <Input value={maxLeverage} onChange={(e) => setMaxLeverage(e.target.value)} inputMode="decimal" placeholder="ex.: 3" className="w-36" />
          </Field>
          <Field label="Score mínimo">
            <Input value={minScore} onChange={(e) => setMinScore(e.target.value)} inputMode="numeric" placeholder="ex.: 60" className="w-32" />
          </Field>
          <Field label="Liquidez mínima (R$ mil/dia)">
            <Input value={minVolume} onChange={(e) => setMinVolume(e.target.value)} inputMode="decimal" placeholder="ex.: 1000" className="w-40" />
          </Field>
          <p className="max-w-md text-sm text-muted-foreground">
            Bancos e seguradoras não têm dívida/EBITDA: o filtro usa dívida líq./PL quando existe e, sem ela, deixa a ação passar.
          </p>
        </div>
      )}

      <p className="text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{filtered.length}</span> de {rows.length} ações ·{" "}
        <span className="font-medium text-foreground">{below}</span> abaixo do teto · <span className="font-medium text-success">{opportunities}</span> abaixo do teto e
        fora da carteira (marcadas com a faixa verde)
      </p>

      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <Table containerClassName="max-h-[calc(100vh-17rem)] overflow-auto">
          <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_var(--border)]">
            <TableRow className="hover:bg-transparent">
              {cols.map((c) => {
                const active = sort.id === c.id;
                const Icon = !active ? ArrowUpDown : sort.dir === 1 ? ArrowUp : ArrowDown;
                return (
                  <TableHead key={c.id} className={cn("h-11 px-3 font-normal text-muted-foreground", c.align === "left" ? "text-left" : "text-right")} title={c.hint}>
                    {c.sort ? (
                      <button
                        type="button"
                        className={cn("inline-flex items-center gap-1 hover:text-foreground", active && "font-medium text-foreground")}
                        onClick={() => setSort((s) => (s.id === c.id ? { id: c.id, dir: s.dir === 1 ? -1 : 1 } : { id: c.id, dir: c.asc ? 1 : -1 }))}
                      >
                        {c.id === "dyAvgN" ? `DY médio ${years}a` : c.label}
                        <Icon className={cn("size-3.5", !active && "opacity-40")} />
                      </button>
                    ) : (
                      c.label
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((r) => {
              const ctx: Ctx = {
                r,
                years,
                priceSrc: r.provenance.price && { ...r.provenance.price, kind: "date" },
                divSrc: r.provenance.dividends && { ...r.provenance.dividends, kind: "instant" },
                sectorSrc: r.provenance.sector && { ...r.provenance.sector, kind: "instant" },
                finSrc: r.provenance.financials && { ...r.provenance.financials, kind: "date" },
              };
              const opportunity = r.signal === "ABAIXO" && r.list !== "CARTEIRA";
              return (
                <TableRow key={r.ticker} className={cn(opportunity && "shadow-[inset_3px_0_0_0_var(--success)]")}>
                  {cols.map((c) => (
                    <TableCell key={c.id} className={cn("px-3 py-2.5", c.align === "left" ? "text-left" : "text-right")}>
                      {c.cell(ctx)}
                    </TableCell>
                  ))}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {filtered.length === 0 && <p className="px-5 py-10 text-center text-muted-foreground">Nenhuma ação com esses filtros.</p>}
      </div>
    </div>
  );
}
