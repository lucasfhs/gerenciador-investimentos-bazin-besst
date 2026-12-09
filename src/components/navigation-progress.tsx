"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

/** Endereço comparável (sem o hash): navegar só para uma âncora não carrega nada. */
const key = (url: URL) => url.pathname + url.search;

type Phase = "idle" | "loading" | "done" | "fading";

/**
 * Barra de progresso no topo durante a troca de rota.
 *
 * Começa no clique de qualquer link interno (abas, tickers, cartões): antes de a URL mudar o Next
 * ainda está buscando a página nova, e sem isso a tela antiga fica parada sem aviso. Termina quando
 * a rota muda (a página nova já mostra o próprio skeleton). Com cacheComponents, os hooks de
 * navegação ficam dentro de <Suspense> no layout.
 */
export function NavigationProgress() {
  const route = `${usePathname()}?${useSearchParams().toString()}`;
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [seenRoute, setSeenRoute] = useState(route);

  // Rota nova na tela: completa (ajuste de estado durante o render, sem efeito).
  if (seenRoute !== route) {
    setSeenRoute(route);
    if (phase === "loading") setPhase("done");
  }

  // Clique num link interno que leva a outra página: começa.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || key(url) === key(new URL(location.href))) return;
      setProgress(8);
      setPhase("loading");
    };
    // Fase de captura: o <Link> do Next chama preventDefault() no próprio handler, antes da fase de bolha.
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (phase === "loading") {
      // Avança devagar até ~90% enquanto espera; nunca termina sozinha.
      const tick = setInterval(() => setProgress((w) => w + (90 - w) * 0.08), 200);
      // Rede caída ou navegação cancelada: não deixa a barra presa.
      const giveUp = setTimeout(() => setPhase("done"), 15_000);
      return () => {
        clearInterval(tick);
        clearTimeout(giveUp);
      };
    }
    // Fim em fases: enche até 100%, some, e só então volta a zero (sem animação visível).
    if (phase === "done") {
      const t = setTimeout(() => setPhase("fading"), 200);
      return () => clearTimeout(t);
    }
    if (phase === "fading") {
      const t = setTimeout(() => {
        setPhase("idle");
        setProgress(0);
      }, 250);
      return () => clearTimeout(t);
    }
  }, [phase]);

  const width = phase === "idle" ? 0 : phase === "loading" ? progress : 100;
  return (
    <div
      role="progressbar"
      aria-label="Carregando página"
      aria-hidden={phase === "idle"}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(width)}
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px]"
    >
      <div
        className={cn(
          "h-full bg-link shadow-[0_0_8px_var(--color-link)] ease-out motion-reduce:transition-none",
          phase === "idle" ? "opacity-0 transition-none" : "transition-[width,opacity] duration-200",
          phase === "fading" && "opacity-0",
        )}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}
