import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Faixa de título da página (fundo de cartão e borda inferior), largura total. */
export function PageHeader({ title, description, actions, wide }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; wide?: boolean }) {
  return (
    <div className="border-b bg-card">
      <div className={cn("mx-auto flex", wide ? "max-w-[2200px]" : "max-w-[1600px]", " flex-wrap items-end justify-between gap-4 px-4 py-8 sm:px-6 sm:py-10")}>
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          {description && <div className="mt-2 max-w-3xl text-base text-muted-foreground">{description}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** Área de conteúdo abaixo da faixa de título. */
export function PageBody({ children, className, wide }: { children: ReactNode; className?: string; wide?: boolean }) {
  return <div className={cn("mx-auto space-y-6 px-4 py-8 sm:px-6", wide ? "max-w-[2200px]" : "max-w-[1600px]", className)}>{children}</div>;
}

/** Cartão com título (shadcn Card). `flush` tira o espaçamento interno (para tabelas). */
export function Panel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
  flush = false,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  flush?: boolean;
}) {
  const hasHeader = title || description || actions;
  return (
    <Card className={cn("gap-0 py-0 shadow-xs ring-0 border", className)}>
      {hasHeader && (
        <CardHeader className="border-b py-4!">
          {title && <CardTitle className="text-base font-semibold">{title}</CardTitle>}
          {description && <CardDescription>{description}</CardDescription>}
          {actions && <CardAction className="flex items-center gap-2">{actions}</CardAction>}
        </CardHeader>
      )}
      <CardContent className={cn(flush ? "px-0" : "py-5", bodyClassName)}>{children}</CardContent>
    </Card>
  );
}

/** Indicador (KPI): rótulo, valor grande, nota. */
export function Stat({
  label,
  value,
  note,
  tone,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  note?: ReactNode;
  tone?: "good" | "bad" | "warn" | "muted";
  className?: string;
}) {
  return (
    <Card className={cn("gap-1 border px-5 py-5 shadow-xs ring-0", className)}>
      <div className="text-sm text-muted-foreground">{label}</div>
      <div
        className={cn(
          "text-2xl font-semibold tracking-tight tabular-nums",
          tone === "good" && "text-success",
          tone === "bad" && "text-destructive",
          tone === "warn" && "text-amber-700 dark:text-warning",
          tone === "muted" && "text-muted-foreground",
        )}
      >
        {value}
      </div>
      {note && <div className="text-sm text-muted-foreground">{note}</div>}
    </Card>
  );
}

/** Lista de avisos (shadcn Alert). */
export function Warnings({ items, title }: { items: string[]; title?: string }) {
  if (!items.length) return null;
  return (
    <Alert className="border-warning/40 bg-warning/8">
      <AlertTriangle className="text-amber-600 dark:text-warning" />
      {title && <AlertTitle>{title}</AlertTitle>}
      <AlertDescription className="text-foreground/85">
        <ul className="space-y-1">
          {items.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}

/** Esqueleto de carregamento genérico. */
export function LoadingBody({ cards = 4 }: { cards?: number }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Carregando">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {Array.from({ length: cards }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-xl" />
    </div>
  );
}
