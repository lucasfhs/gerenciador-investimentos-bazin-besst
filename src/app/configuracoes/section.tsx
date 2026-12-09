import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Cartão de configuração no estilo Vercel: título, descrição, conteúdo e rodapé com a ação. */
export function SettingsCard({
  title,
  description,
  children,
  footer,
  footerNote,
  className,
  bodyClassName,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  footerNote?: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <Card className={cn("gap-0 overflow-hidden border py-0 shadow-xs ring-0", className)}>
      <div className="space-y-1.5 px-6 pt-6">
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        {description && <div className="max-w-4xl text-muted-foreground">{description}</div>}
      </div>
      <div className={cn("px-6 py-6", bodyClassName)}>{children}</div>
      {(footer || footerNote) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/50 px-6 py-3.5">
          <div className="text-sm text-muted-foreground">{footerNote}</div>
          <div className="flex items-center gap-3">{footer}</div>
        </div>
      )}
    </Card>
  );
}
