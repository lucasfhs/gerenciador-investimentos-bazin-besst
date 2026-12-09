import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DASH } from "@/lib/format";

const MAP = {
  ABAIXO: { label: "Abaixo do teto", variant: "success", Icon: ArrowDownRight },
  PERTO: { label: "Perto do teto", variant: "warning", Icon: Minus },
  ACIMA: { label: "Acima do teto", variant: "muted", Icon: ArrowUpRight },
} as const;

/** Sinal em relação ao preço-teto: ícone + texto (nunca só cor). */
export function SignalBadge({ signal, className }: { signal: "ABAIXO" | "PERTO" | "ACIMA" | null; className?: string }) {
  if (!signal) return <span className="text-muted-foreground">{DASH}</span>;
  const { label, variant, Icon } = MAP[signal];
  return (
    <Badge variant={variant} className={className}>
      <Icon data-icon="inline-start" />
      {label}
    </Badge>
  );
}
