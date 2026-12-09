"use client";

import { RotateCcw } from "lucide-react";
import { resetDemo } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { ActionMessage } from "./action-message";
import { useAction } from "./use-action";

export function ResetDemoButton() {
  const { pending, msg, run } = useAction();
  return (
    <span className="flex items-center gap-2">
      <ActionMessage msg={msg} />
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(resetDemo)}>
        <RotateCcw />
        Restaurar demo
      </Button>
    </span>
  );
}
