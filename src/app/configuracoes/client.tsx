"use client";

import { useId, useMemo, useState } from "react";
import { Copy, Plus, Search, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Toggle } from "@/components/ui/toggle";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActionMessage } from "@/components/action-message";
import { useAction } from "@/components/use-action";
import { activateProfile, deleteProfile, duplicateProfile, saveProfile, setSectorManual } from "@/app/actions";
import { DEMO_MODE, DEMO_UNAVAILABLE } from "@/lib/demo";
import type { ProfileFull } from "@/server/queries";
import { DEFAULT_WEIGHTS, SCORE_LABELS, type ScoreKey, type ScoreWeights } from "@/domain/score";
import { SettingsCard } from "./section";

const pct = (v: number) => (v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const YEARS = [3, 5, 10].map((n) => ({ value: String(n), label: `${n} anos` }));

function Field({ label, hint, children, id }: { label: string; hint?: string; children: React.ReactNode; id?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="font-normal text-muted-foreground">
        {label}
      </Label>
      {children}
      {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
    </div>
  );
}

function SubHeading({ title, hint }: { title: string; hint?: React.ReactNode }) {
  return (
    <div className="mb-4">
      <h3 className="text-base font-semibold">{title}</h3>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}

function ProfileForm({ profile, knownSectors, actions }: { profile: ProfileFull; knownSectors: string[]; actions: React.ReactNode }) {
  const uid = useId();
  const [name, setName] = useState(profile.name);
  const [minYield, setMinYield] = useState(pct(profile.minYield));
  const [years, setYears] = useState(profile.years);
  const [excludeExtraordinary, setExclude] = useState(profile.excludeExtraordinary);
  const [factor, setFactor] = useState(profile.extraordinaryFactor.toLocaleString("pt-BR"));
  const [near, setNear] = useState(pct(profile.nearThreshold));
  const [perennial, setPerennial] = useState<string[]>(profile.perennialSectors);
  const [sectorYields, setSectorYields] = useState<Record<string, string>>(
    Object.fromEntries(Object.entries(profile.sectorYields).map(([k, v]) => [k, pct(v)])),
  );
  const [newYieldSector, setNewYieldSector] = useState("");
  const [weights, setWeights] = useState<ScoreWeights>(profile.scoreWeights);
  const { pending, msg, run } = useAction();
  const weightTotal = Object.values(weights).reduce((a, b) => a + b, 0);

  const yieldSectors = [...new Set([...perennial, ...Object.keys(sectorYields)])].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const otherSectors = knownSectors.filter((s) => !yieldSectors.includes(s));
  const togglePerennial = (s: string) => setPerennial((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s].sort()));

  return (
    <SettingsCard
      title={
        <span className="flex items-center gap-2">
          {profile.name}
          {profile.active && <Badge variant="info">ativo</Badge>}
        </span>
      }
      description="Preço-teto = provento médio dos últimos N anos ÷ yield mínimo. Salvar recalcula os indicadores deste perfil."
      bodyClassName="space-y-8"
      footerNote={actions}
      footer={
        <>
          <ActionMessage msg={msg} />
          <Button
            disabled={pending}
            onClick={() =>
              run(() =>
                saveProfile({
                  id: profile.id,
                  name,
                  minYield,
                  years: years as 3 | 5 | 10,
                  excludeExtraordinary,
                  extraordinaryFactor: factor,
                  nearThreshold: near,
                  perennialSectors: perennial,
                  sectorYields,
                  scoreWeights: weights,
                }),
              )
            }
          >
            {pending ? "Salvando e recalculando…" : "Salvar perfil"}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-5">
        <Field label="Nome do perfil" id={`${uid}-nome`}>
          <Input id={`${uid}-nome`} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Yield mínimo global (%)" id={`${uid}-yield`}>
          <Input id={`${uid}-yield`} value={minYield} onChange={(e) => setMinYield(e.target.value)} inputMode="decimal" />
        </Field>
        <Field label="Anos da média (N)">
          <Select value={String(years)} onValueChange={(v) => setYears(Number(v))} items={YEARS}>
            <SelectTrigger className="w-full" aria-label="Anos da média">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {YEARS.map((y) => (
                <SelectItem key={y.value} value={y.value}>
                  {y.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label='"Perto do teto" até (% acima)' id={`${uid}-perto`}>
          <Input id={`${uid}-perto`} value={near} onChange={(e) => setNear(e.target.value)} inputMode="decimal" />
        </Field>
        <Field label="Fator de extraordinário" hint="pagamento > fator × total anual típico" id={`${uid}-fator`}>
          <Input id={`${uid}-fator`} value={factor} onChange={(e) => setFactor(e.target.value)} inputMode="decimal" />
        </Field>
      </div>

      <div className="flex items-center gap-3">
        <Switch id={`${uid}-extra`} checked={excludeExtraordinary} onCheckedChange={setExclude} />
        <Label htmlFor={`${uid}-extra`} className="font-normal">
          Excluir proventos extraordinários da média do preço-teto
        </Label>
      </div>

      <Separator />

      <div>
        <SubHeading title="Setores perenes (BESST)" hint="Clique para marcar ou desmarcar. Ações destes setores ganham a etiqueta BESST e o filtro “Só BESST”." />
        <div className="flex flex-wrap gap-2">
          {knownSectors.map((s) => (
            <Toggle key={s} variant="outline" size="sm" pressed={perennial.includes(s)} onPressedChange={() => togglePerennial(s)}>
              {s}
            </Toggle>
          ))}
        </div>
      </div>

      <Separator />

      <div>
        <SubHeading title="Yield mínimo por setor" hint={`Vazio = usa o global (${minYield}%).`} />
        <div className="flex flex-wrap items-end gap-4">
          {yieldSectors.map((s) => (
            <Field key={s} label={s} id={`${uid}-y-${s}`}>
              <Input
                id={`${uid}-y-${s}`}
                value={sectorYields[s] ?? ""}
                onChange={(e) => setSectorYields((y) => ({ ...y, [s]: e.target.value }))}
                placeholder={minYield}
                inputMode="decimal"
                className="w-28"
              />
            </Field>
          ))}
          <Field label="Outro setor">
            <span className="flex gap-2">
              <Select value={newYieldSector} onValueChange={(v) => setNewYieldSector(String(v ?? ""))} items={otherSectors.map((s) => ({ value: s, label: s }))}>
                <SelectTrigger className="w-52" aria-label="Outro setor">
                  <SelectValue placeholder="Escolha…" />
                </SelectTrigger>
                <SelectContent>
                  {otherSectors.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                disabled={!newYieldSector}
                onClick={() => {
                  setSectorYields((y) => ({ ...y, [newYieldSector]: "" }));
                  setNewYieldSector("");
                }}
              >
                <Plus /> Adicionar
              </Button>
            </span>
          </Field>
        </div>
      </div>

      <Separator />

      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <SubHeading
            title="Pesos do score (0–50)"
            hint={`Pesos relativos: o score divide pela soma (${weightTotal}). Componente sem dado sai da conta. Peso 0 desliga o componente.`}
          />
          <Button variant="ghost" size="sm" onClick={() => setWeights(DEFAULT_WEIGHTS)}>
            Restaurar padrão
          </Button>
        </div>
        <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
          {(Object.keys(SCORE_LABELS) as ScoreKey[]).map((k) => (
            <div key={k} className="space-y-3">
              <div className="flex items-baseline justify-between">
                <Label className="font-normal">{SCORE_LABELS[k]}</Label>
                <span className="tabular-nums">
                  <span className="font-semibold">{weights[k]}</span>
                  {weightTotal > 0 && <span className="ml-1.5 text-sm text-muted-foreground">({Math.round((weights[k] / weightTotal) * 100)}%)</span>}
                </span>
              </div>
              <Slider
                min={0}
                max={50}
                step={5}
                value={[weights[k]]}
                onValueChange={(v) => setWeights((w) => ({ ...w, [k]: Array.isArray(v) ? v[0] : v }))}
                aria-label={`Peso de ${SCORE_LABELS[k]}`}
              />
            </div>
          ))}
        </div>
      </div>
    </SettingsCard>
  );
}

export function ProfilesEditor({ profiles, knownSectors }: { profiles: ProfileFull[]; knownSectors: string[] }) {
  const active = profiles.find((p) => p.active) ?? profiles[0];
  const [selectedId, setSelectedId] = useState(active?.id);
  const selected = profiles.find((p) => p.id === selectedId) ?? active;
  const { pending, msg, run } = useAction();
  if (!selected) return <p>Nenhum perfil. Rode <code>npm run setup</code>.</p>;

  const actions = (
    <span className="flex flex-wrap items-center gap-2">
      {!selected.active && (
        <Button variant="outline" size="sm" disabled={pending} onClick={() => run(() => activateProfile(selected.id), `"${selected.name}" ativado`)}>
          Ativar este perfil
        </Button>
      )}
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => duplicateProfile(selected.id))}>
        <Copy /> Duplicar
      </Button>
      {!selected.active && (
        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" disabled={pending} onClick={() => run(() => deleteProfile(selected.id), "Perfil excluído")}>
          <Trash2 /> Excluir
        </Button>
      )}
      <ActionMessage msg={msg} />
    </span>
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Perfis de estratégia</h2>
          <p className="text-muted-foreground">O perfil ativo define o preço-teto e o sinal em todas as telas. Alternar é instantâneo: os indicadores ficam pré-calculados.</p>
        </div>
      </div>
      <Tabs value={String(selected.id)} onValueChange={(v) => setSelectedId(Number(v))}>
        <TabsList className="h-10 flex-wrap">
          {profiles.map((p) => (
            <TabsTrigger key={p.id} value={String(p.id)} className="px-3.5">
              {p.name}
              {p.active && <span className="ml-1.5 size-1.5 rounded-full bg-link" aria-label="ativo" />}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <ProfileForm key={`${selected.id}-${JSON.stringify(selected)}`} profile={selected} knownSectors={knownSectors} actions={actions} />
    </section>
  );
}

interface CompanyRow {
  code: string;
  name: string;
  b3Sector: string | null;
  sector: string | null;
  sectorManual: string | null;
  tickers: string[];
}

function SectorRow({ c }: { c: CompanyRow }) {
  const [value, setValue] = useState(c.sectorManual ?? "");
  const { pending, msg, run } = useAction();
  return (
    <TableRow>
      <TableCell className="pl-6 font-mono font-semibold">{c.tickers.join(", ")}</TableCell>
      <TableCell className="max-w-72 truncate" title={c.name}>
        {c.name}
      </TableCell>
      <TableCell className="max-w-80 truncate text-muted-foreground" title={c.b3Sector ?? undefined}>
        {c.b3Sector ?? "—"}
      </TableCell>
      <TableCell>{c.sector ?? "—"}</TableCell>
      <TableCell className="pr-6">
        <span className="flex items-center gap-2">
          <Input
            list="sectors-list"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="(usar o da B3)"
            className="h-8 w-48"
            aria-label={`Setor manual de ${c.name}`}
            disabled={DEMO_MODE}
            title={DEMO_MODE ? DEMO_UNAVAILABLE : undefined}
          />
          <Button size="sm" variant="outline" disabled={DEMO_MODE || pending || value === (c.sectorManual ?? "")} onClick={() => run(() => setSectorManual(c.code, value || null), "Salvo")}>
            Salvar
          </Button>
          <ActionMessage msg={msg} />
        </span>
      </TableCell>
    </TableRow>
  );
}

export function SectorCorrections({ companies, knownSectors }: { companies: CompanyRow[]; knownSectors: string[] }) {
  const [q, setQ] = useState("");
  const [onlyManual, setOnlyManual] = useState(false);
  const shown = useMemo(() => {
    const t = q.trim().toUpperCase();
    return companies.filter(
      (c) => (!onlyManual || c.sectorManual) && (!t || c.name.toUpperCase().includes(t) || c.tickers.some((x) => x.includes(t)) || (c.sector ?? "").toUpperCase().includes(t)),
    );
  }, [companies, q, onlyManual]);
  return (
    <SettingsCard
      title="Correção de setor"
      description={
        DEMO_MODE
          ? "O setor vem da classificação da B3. Na versão demo as correções ficam só para consulta: elas mudam os dados de mercado de todos os visitantes."
          : "O setor vem da classificação da B3. Uma correção manual prevalece e não é sobrescrita pela ingestão. Deixe vazio para voltar ao da B3."
      }
      bodyClassName="px-0 pb-0"
    >
      <div className="flex flex-wrap items-center gap-4 px-6 pb-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar ticker, empresa ou setor" className="w-72 pl-9" aria-label="Buscar empresa" />
        </div>
        <div className="flex items-center gap-3">
          <Switch id="so-manual" checked={onlyManual} onCheckedChange={setOnlyManual} />
          <Label htmlFor="so-manual" className="font-normal">
            Só com correção manual
          </Label>
        </div>
        <span className="text-sm text-muted-foreground">{shown.length} empresas</span>
      </div>
      <datalist id="sectors-list">
        {knownSectors.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <div className="border-t">
        <Table containerClassName="max-h-[60vh] overflow-auto">
          <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_var(--border)]">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-6 font-normal text-muted-foreground">Tickers</TableHead>
              <TableHead className="font-normal text-muted-foreground">Empresa</TableHead>
              <TableHead className="font-normal text-muted-foreground">Classificação B3</TableHead>
              <TableHead className="font-normal text-muted-foreground">Setor (B3)</TableHead>
              <TableHead className="pr-6 font-normal text-muted-foreground">Correção manual</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((c) => (
              <SectorRow key={`${c.code}-${c.sectorManual}`} c={c} />
            ))}
          </TableBody>
        </Table>
      </div>
    </SettingsCard>
  );
}
