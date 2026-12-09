"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export const NAV = [
  { href: "/", label: "Visão geral" },
  { href: "/oportunidades", label: "Oportunidades" },
  { href: "/carteira", label: "Carteira perene" },
  { href: "/investimentos", label: "Meus investimentos" },
  { href: "/aporte", label: "Aporte" },
  { href: "/calendario", label: "Calendário" },
  { href: "/simulador", label: "Simulador" },
  { href: "/alertas", label: "Alertas" },
  { href: "/configuracoes", label: "Configurações" },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

/** Abas de navegação com sublinhado na página atual. Com cacheComponents, `usePathname` fica dentro de <Suspense>. */
export function NavTabs() {
  return <NavTabsList path={usePathname()} />;
}

/** Versão sem hook, usada como fallback estático. */
export function NavTabsList({ path }: { path: string }) {
  return (
    <nav aria-label="Principal" className="-mb-px flex gap-1 overflow-x-auto [scrollbar-width:none]">
      {NAV.map((it) => {
        const active = isActive(path, it.href);
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative shrink-0 rounded-md px-3 py-3 text-sm transition-colors",
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              "after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full",
              active && "after:bg-foreground",
            )}
          >
            <span className="rounded-md px-1 py-1 hover:bg-muted">{it.label}</span>
            <PendingUnderline />
          </Link>
        );
      })}
    </nav>
  );
}

/** Sublinhado pulsando na aba clicada enquanto a página nova carrega (some se a rota já estava pré-carregada). */
function PendingUnderline() {
  const { pending } = useLinkStatus();
  return <span aria-hidden className={cn("absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-link transition-opacity", pending ? "animate-pulse opacity-100" : "opacity-0")} />;
}
