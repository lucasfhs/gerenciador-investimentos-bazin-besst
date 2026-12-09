"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ActionMessage } from "@/components/action-message";
import { useAction } from "@/components/use-action";
import { saveTaxRates } from "@/app/actions";
import { SettingsCard } from "./section";

const LABELS: [string, string][] = [
  ["DIVIDENDO", "Dividendos"],
  ["JCP", "Juros sobre capital próprio (JCP)"],
  ["RENDIMENTO", "Rendimentos"],
  ["OUTRO", "Outros proventos"],
];

const pct = (v: number | undefined) => ((v ?? 0) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 });

export function TaxForm({ rates, configured }: { rates: Record<string, number | undefined>; configured: boolean }) {
  const [values, setValues] = useState<Record<string, string>>(Object.fromEntries(LABELS.map(([k]) => [k, pct(rates[k])])));
  const { pending, msg, run } = useAction();
  return (
    <SettingsCard
      title="Imposto de renda sobre proventos"
      description={
        <>
          Alíquota retida aplicada ao valor bruto para calcular a renda líquida em Meus investimentos e no Aporte. O app não embute nenhuma regra tributária:
          confira a legislação vigente (limites de isenção, alíquotas de JCP e tributação de dividendos mudaram recentemente) e preencha conforme o seu caso.
        </>
      }
      footerNote={configured ? "Alíquotas em uso nos cálculos de renda líquida." : "Ainda não configurado: os valores são mostrados brutos."}
      footer={
        <>
          <ActionMessage msg={msg} />
          <Button disabled={pending} onClick={() => run(() => saveTaxRates(values))}>
            {pending ? "Salvando…" : "Salvar"}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-5 md:grid-cols-4">
        {LABELS.map(([k, label]) => (
          <div key={k} className="flex flex-col gap-1.5">
            <Label htmlFor={`ir-${k}`} className="font-normal text-muted-foreground">
              {label}
            </Label>
            <div className="relative">
              <Input id={`ir-${k}`} value={values[k]} onChange={(e) => setValues((v) => ({ ...v, [k]: e.target.value }))} inputMode="decimal" className="pr-8 tabular-nums" />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">%</span>
            </div>
          </div>
        ))}
      </div>
    </SettingsCard>
  );
}
