import { cn } from "@/lib/utils";

export function ActionMessage({ msg }: { msg: { ok: boolean; text: string } | null }) {
  if (!msg) return null;
  return (
    <span role="status" className={cn("text-sm", msg.ok ? "text-success" : "text-destructive")}>
      {msg.text}
    </span>
  );
}
