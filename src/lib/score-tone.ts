/** Classes de cor do score (faixas: ≥75, ≥55, ≥40, abaixo). Sempre acompanhadas do número. */
export function scoreTone(score: number | null): string {
  if (score === null) return "border-border bg-muted text-muted-foreground";
  if (score >= 75) return "border-success/30 bg-success/10 text-success";
  if (score >= 55) return "border-link/30 bg-link/10 text-link";
  if (score >= 40) return "border-warning/40 bg-warning/12 text-amber-700 dark:text-warning";
  return "border-destructive/30 bg-destructive/10 text-destructive";
}
