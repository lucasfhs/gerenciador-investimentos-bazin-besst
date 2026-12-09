"use client";

import { Button } from "@/components/ui/button";
import { addToList, removeFromLists } from "@/app/actions";
import { useAction } from "./use-action";
import { ActionMessage } from "./action-message";

/** Botões para colocar/tirar uma ação da carteira perene ou do radar. */
export function ListButtons({ ticker, list, compact = false }: { ticker: string; list: "CARTEIRA" | "RADAR" | null; compact?: boolean }) {
  const { pending, msg, run } = useAction();
  const size = compact ? "xs" : "sm";
  return (
    <span className={compact ? "inline-flex items-center gap-1 whitespace-nowrap" : "inline-flex flex-wrap items-center gap-1"}>
      {list !== "CARTEIRA" && (
        <Button size={size} variant="outline" disabled={pending} onClick={() => run(() => addToList(ticker, "CARTEIRA"))} title="Adicionar à carteira perene">
          + Carteira
        </Button>
      )}
      {list === null && (
        <Button size={size} variant="ghost" disabled={pending} onClick={() => run(() => addToList(ticker, "RADAR"))} title="Adicionar ao radar">
          + Radar
        </Button>
      )}
      {list === "CARTEIRA" && !compact && (
        <Button size={size} variant="ghost" disabled={pending} onClick={() => run(() => addToList(ticker, "RADAR"))}>
          Mover para o radar
        </Button>
      )}
      {list !== null && !compact && (
        <Button size={size} variant="ghost" disabled={pending} onClick={() => run(() => removeFromLists(ticker))}>
          Remover {list === "CARTEIRA" ? "da carteira" : "do radar"}
        </Button>
      )}
      {!compact && <ActionMessage msg={msg} />}
      {compact && msg && !msg.ok && <span className="text-sm text-destructive">{msg.text}</span>}
    </span>
  );
}
