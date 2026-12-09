"use client";

import { useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions";

/** Executa uma Server Action com estado de "salvando" e mensagem de erro/sucesso. */
export function useAction() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = (fn: () => Promise<ActionResult>, success?: string) =>
    start(async () => {
      const r = await fn();
      if (r.ok) setMsg(success || r.message ? { ok: true, text: r.message ?? success! } : null);
      else setMsg({ ok: false, text: r.error });
    });
  return { pending, msg, run, clear: () => setMsg(null) };
}
