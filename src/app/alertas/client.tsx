"use client";

import { Button } from "@/components/ui/button";
import { ActionMessage } from "@/components/action-message";
import { useAction } from "@/components/use-action";
import { markAlertsRead } from "@/app/actions";

export function MarkRead({ ids }: { ids: number[] | "all" }) {
  const { pending, msg, run } = useAction();
  return (
    <span className="inline-flex items-center gap-2">
      <Button size={ids === "all" ? "default" : "sm"} variant="outline" disabled={pending} onClick={() => run(() => markAlertsRead(ids))}>
        {ids === "all" ? "Marcar todos como lidos" : "Marcar como lido"}
      </Button>
      <ActionMessage msg={msg} />
    </span>
  );
}
